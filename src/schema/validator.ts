import yaml from 'js-yaml';
import type { SchemaResolver } from './resolver.js';
import { OPEN_ENUM } from './enums.js';
import { Validators } from '../utils/validators.js';
import { isIP } from 'net';
import { FIELD_RULES, ONE_OF_RULES, isRuleRequired } from '../prompts/rules.js';

export interface ValidationIssue {
  /** Document index in the file (0-based). */
  doc: number;
  /** Field path, e.g. spec.template.spec.containers[0].image */
  path: string;
  message: string;
}

const QUANTITY_REF = '#/definitions/io.k8s.apimachinery.pkg.api.resource.Quantity';
const QUANTITY = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+|Ki|Mi|Gi|Ti|Pi|Ei|n|u|m|k|M|G|T|P|E)?$/;

function typeName(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

/**
 * Offline structural validation of manifests against the Kubernetes OpenAPI schema:
 * unknown fields, missing required fields, wrong types, invalid enum values and quantities.
 * It does not replace server-side validation (cross-field rules, admission webhooks, ...).
 */
export class ManifestValidator {
  constructor(private resolver: SchemaResolver) {}

  validateText(text: string): ValidationIssue[] {
    let docs: unknown[];
    try {
      docs = yaml.loadAll(text);
    } catch (e: any) {
      return [{ doc: 0, path: '', message: `Invalid YAML: ${e.reason || e.message}` }];
    }
    const issues: ValidationIssue[] = [];
    docs.forEach((d, i) => {
      if (d === null || d === undefined) return; // empty document between separators
      issues.push(...this.validateObject(d, i));
    });
    return issues;
  }

  validateObject(doc: any, docIndex = 0): ValidationIssue[] {
    const issues: ValidationIssue[] = [];
    if (typeName(doc) !== 'object') {
      return [{ doc: docIndex, path: '', message: `Expected a Kubernetes object, got ${typeName(doc)}` }];
    }
    if (typeof doc.apiVersion !== 'string' || typeof doc.kind !== 'string') {
      return [{ doc: docIndex, path: '', message: 'Missing apiVersion or kind' }];
    }
    const defName = this.resolver.findResourceDefinition(doc.kind, doc.apiVersion);
    if (!defName) {
      return [
        {
          doc: docIndex,
          path: '',
          message: `Unknown resource ${doc.kind} (${doc.apiVersion}) — not a built-in Kubernetes resource, or not in this schema version`
        }
      ];
    }
    this.check(doc, { $ref: `#/definitions/${defName}` }, '', docIndex, issues, 0);
    if (!doc.metadata?.name && !doc.metadata?.generateName) {
      issues.push({ doc: docIndex, path: 'metadata.name', message: 'missing required field' });
    }
    const seen = new Set<string>();
    for (const [path, message] of [...semanticChecks(doc), ...ruleChecks(doc)]) {
      // The same requirement can be expressed by both checks; report it once per field.
      if (seen.has(path)) continue;
      seen.add(path);
      issues.push({ doc: docIndex, path, message });
    }
    return issues;
  }

  private check(value: any, rawDef: any, path: string, doc: number, issues: ValidationIssue[], depth: number) {
    if (depth > 60) return;
    const add = (message: string, p = path) => issues.push({ doc, path: p, message });
    const def = this.resolver.deref(rawDef) ?? {};

    if (value === null) return; // null means "unset" for the API server

    if (def.format === 'int-or-string') {
      if (typeof value !== 'string' && !Number.isInteger(value)) add(`expected integer or string, got ${typeName(value)}`);
      return;
    }
    if (rawDef?.$ref === QUANTITY_REF) {
      if (typeof value === 'number') return;
      if (typeof value !== 'string' || !QUANTITY.test(value)) add(`invalid quantity ${JSON.stringify(value)} (e.g. 500m, 1, 128Mi)`);
      return;
    }

    // Free-form (RawExtension, JSON, preserve-unknown-fields): anything goes.
    if (!def.type && !def.properties && !def.additionalProperties && !def.items) return;

    if (def.additionalProperties && !def.properties) {
      if (typeName(value) !== 'object') return add(`expected a map, got ${typeName(value)}`);
      for (const [k, v] of Object.entries(value)) this.check(v, def.additionalProperties, `${path}.${k}`, doc, issues, depth + 1);
      return;
    }

    if (def.type === 'array') {
      if (!Array.isArray(value)) return add(`expected a list, got ${typeName(value)}`);
      value.forEach((v, i) => this.check(v, def.items, `${path}[${i}]`, doc, issues, depth + 1));
      return;
    }

    if (def.properties || def.type === 'object') {
      if (typeName(value) !== 'object') return add(`expected an object, got ${typeName(value)}`);
      const props: Record<string, any> = def.properties ?? {};
      if (def.properties) {
        for (const k of Object.keys(value)) {
          const p = path ? `${path}.${k}` : k;
          if (!(k in props)) {
            if (!def['x-kubernetes-preserve-unknown-fields']) add('unknown field', p);
          } else {
            this.check(value[k], props[k], p, doc, issues, depth + 1);
          }
        }
      }
      for (const req of def.required ?? []) {
        if (!(req in value)) add('missing required field', path ? `${path}.${req}` : req);
      }
      return;
    }

    switch (def.type) {
      case 'string':
        if (typeof value !== 'string') return add(`expected a string, got ${typeName(value)}${typeof value === 'number' ? ' (quote it)' : ''}`);
        if (Array.isArray(def.enum) && def.enum.length && !def[OPEN_ENUM] && !def.enum.includes(value)) {
          add(`invalid value ${JSON.stringify(value)}; allowed: ${def.enum.join(', ')}`);
        }
        return;
      case 'integer':
        if (!Number.isInteger(value)) add(`expected an integer, got ${typeName(value)}`);
        return;
      case 'number':
        if (typeof value !== 'number') add(`expected a number, got ${typeName(value)}`);
        return;
      case 'boolean':
        if (typeof value !== 'boolean') add(`expected true/false, got ${typeName(value)}`);
        return;
    }
  }
}

/** Every object found at a dotted path; list fields are expanded ("spec.rules.http" walks each rule). */
function objectsAt(doc: any, path: string): { value: any; path: string }[] {
  let current: { value: any; path: string }[] = [{ value: doc, path: '' }];
  for (const seg of path ? path.split('.') : []) {
    const next: { value: any; path: string }[] = [];
    for (const { value, path: p } of current) {
      const child = value?.[seg];
      const base = p ? `${p}.${seg}` : seg;
      if (Array.isArray(child)) child.forEach((c, i) => next.push({ value: c, path: `${base}[${i}]` }));
      else if (child !== undefined) next.push({ value: child, path: base });
    }
    current = next;
  }
  return current.filter((c) => c.value !== null && typeof c.value === 'object' && !Array.isArray(c.value));
}

/** Applies the generator's rule table (src/prompts/rules.ts) to a manifest, so both always agree. */
export function ruleChecks(doc: any): [string, string][] {
  const out: [string, string][] = [];
  const at = (p: string, f: string) => (p ? `${p}.${f}` : f);
  for (const rule of FIELD_RULES) {
    if (!rule.kinds.includes(doc.kind)) continue;
    for (const { value: obj, path } of objectsAt(doc, rule.path)) {
      const v = obj[rule.field];
      if (v === undefined) {
        if (!rule.skipIf?.(obj) && isRuleRequired(rule, obj)) out.push([at(path, rule.field), 'required by the API server']);
        continue;
      }
      if (rule.choices && typeof v === 'string' && !rule.choices.includes(v)) {
        out.push([at(path, rule.field), `must be one of: ${rule.choices.join(', ')}`]);
      }
      // Text rules apply to strings and lists of strings (map rules validate key=value input and are skipped here).
      if (rule.validate && !rule.fileInput && !rule.example) {
        for (const item of Array.isArray(v) ? v : [v]) {
          if (typeof item !== 'string') continue;
          const r = rule.validate(item);
          if (r !== true) out.push([at(path, rule.field), r]);
        }
      }
    }
  }
  for (const rule of ONE_OF_RULES) {
    if (!rule.kinds.includes(doc.kind)) continue;
    for (const { value: obj, path } of objectsAt(doc, rule.path)) {
      if (!rule.fields.some((f) => obj[f] !== undefined)) out.push([path || '(root)', `choose ${rule.label}: one of ${rule.fields.join(', ')}`]);
    }
  }
  return out;
}

/**
 * Rules the API server enforces beyond the schema, for the most common resources.
 * Returns [path, message] pairs.
 */
export function semanticChecks(doc: any): [string, string][] {
  const out: [string, string][] = [];
  const kind = doc.kind;
  const spec = doc.spec ?? {};
  const isObj = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);

  if (['Deployment', 'StatefulSet', 'DaemonSet', 'ReplicaSet'].includes(kind) && isObj(spec)) {
    const match = spec.selector?.matchLabels;
    const labels = spec.template?.metadata?.labels ?? {};
    if (isObj(match)) {
      for (const [k, v] of Object.entries(match)) {
        if (labels[k] !== v) {
          out.push(['spec.selector.matchLabels', `selector ${k}=${String(v)} does not match the pod template labels (spec.template.metadata.labels)`]);
        }
      }
    } else if (!spec.selector?.matchExpressions) {
      out.push(['spec.selector', 'a selector is required (usually matchLabels equal to the pod template labels)']);
    }
  }

  // Every container needs an image.
  const podSpecPath: Record<string, string> = {
    Pod: 'spec',
    Deployment: 'spec.template.spec',
    StatefulSet: 'spec.template.spec',
    DaemonSet: 'spec.template.spec',
    ReplicaSet: 'spec.template.spec',
    Job: 'spec.template.spec',
    CronJob: 'spec.jobTemplate.spec.template.spec',
    PodTemplate: 'template.spec'
  };
  if (podSpecPath[kind]) {
    const podSpec = podSpecPath[kind]!.split('.').reduce((o: any, k) => o?.[k], doc);
    for (const list of ['initContainers', 'containers']) {
      (Array.isArray(podSpec?.[list]) ? podSpec[list] : []).forEach((c: any, i: number) => {
        if (isObj(c) && !c.image) out.push([`${podSpecPath[kind]}.${list}[${i}].image`, 'every container needs an image']);
      });
    }
  }

  // Job selectors are generated by the server.
  const jobSpec = kind === 'Job' ? [spec, 'spec'] : kind === 'CronJob' ? [spec.jobTemplate?.spec, 'spec.jobTemplate.spec'] : undefined;
  if (jobSpec && isObj(jobSpec[0]) && jobSpec[0].selector && !jobSpec[0].manualSelector) {
    out.push([`${jobSpec[1]}.selector`, 'is generated by Kubernetes for Jobs — remove it (or set manualSelector: true)']);
  }

  if (kind === 'HorizontalPodAutoscaler' && isObj(spec.scaleTargetRef)) {
    const av = spec.scaleTargetRef.apiVersion;
    if (typeof av !== 'string' || !av.includes('/')) {
      out.push(['spec.scaleTargetRef.apiVersion', 'required, as group/version (e.g. apps/v1 for a Deployment)']);
    }
  }

  const podSpecOf = (k: string) =>
    k === 'Job' ? ['spec.template.spec', spec.template?.spec] : k === 'CronJob' ? ['spec.jobTemplate.spec.template.spec', spec.jobTemplate?.spec?.template?.spec] : undefined;
  const job = podSpecOf(kind);
  if (job && isObj(job[1])) {
    const policy = (job[1] as any).restartPolicy;
    if (policy !== 'Never' && policy !== 'OnFailure') {
      out.push([`${job[0]}.restartPolicy`, `must be Never or OnFailure for a ${kind}${policy ? '' : ' (the default, Always, is not allowed)'}`]);
    }
  }
  if (kind === 'CronJob' && typeof spec.schedule === 'string') {
    const r = Validators.cron(spec.schedule);
    if (r !== true) out.push(['spec.schedule', r]);
  }

  if (kind === 'Service') {
    if (spec.type === 'ExternalName') {
      if (!spec.externalName) out.push(['spec.externalName', 'required when type is ExternalName']);
    } else if (!Array.isArray(spec.ports) || spec.ports.length === 0) {
      out.push(['spec.ports', 'a Service needs at least one port (unless type is ExternalName)']);
    }
  }

  const checkPvcSpec = (s: any, path: string) => {
    if (!isObj(s)) return out.push([path, 'missing required field']);
    if (!Array.isArray(s.accessModes) || s.accessModes.length === 0) out.push([`${path}.accessModes`, 'at least one access mode is required']);
    if (!s.resources?.requests?.storage) out.push([`${path}.resources.requests.storage`, 'the volume size is required, e.g. storage: 10Gi']);
  };
  if (kind === 'PersistentVolumeClaim') checkPvcSpec(doc.spec, 'spec');
  if (kind === 'StatefulSet' && Array.isArray(spec.volumeClaimTemplates)) {
    spec.volumeClaimTemplates.forEach((t: any, i: number) => checkPvcSpec(t?.spec, `spec.volumeClaimTemplates[${i}].spec`));
  }

  if (kind === 'Ingress') {
    if (!spec.defaultBackend && (!Array.isArray(spec.rules) || spec.rules.length === 0)) {
      out.push(['spec.rules', 'an Ingress needs rules or a defaultBackend']);
    }
    const checkBackend = (b: any, path: string) => {
      if (isObj(b?.service) && !b.service.port) out.push([`${path}.service.port`, 'a Service backend needs a port number or name']);
    };
    if (spec.defaultBackend) checkBackend(spec.defaultBackend, 'spec.defaultBackend');
    (Array.isArray(spec.rules) ? spec.rules : []).forEach((rule: any, i: number) => {
      (rule?.http?.paths ?? []).forEach((p: any, j: number) => {
        checkBackend(p?.backend, `spec.rules[${i}].http.paths[${j}].backend`);
        if (p && p.pathType !== 'ImplementationSpecific' && typeof p.path !== 'string') {
          out.push([`spec.rules[${i}].http.paths[${j}].path`, `required when pathType is ${p.pathType ?? 'set'}`]);
        } else if (p && typeof p.path === 'string' && !p.path.startsWith('/')) {
          out.push([`spec.rules[${i}].http.paths[${j}].path`, 'must be an absolute path starting with /']);
        }
      });
    });
  }

  if (kind === 'PersistentVolume' && isObj(doc.spec)) {
    const s = doc.spec;
    if (!s.capacity?.storage) out.push(['spec.capacity.storage', 'the volume size is required, e.g. storage: 10Gi']);
    if (!Array.isArray(s.accessModes) || s.accessModes.length === 0) out.push(['spec.accessModes', 'at least one access mode is required']);
    const sources = ['awsElasticBlockStore', 'azureDisk', 'azureFile', 'cephfs', 'cinder', 'csi', 'fc', 'flexVolume', 'flocker',
      'gcePersistentDisk', 'glusterfs', 'hostPath', 'iscsi', 'local', 'nfs', 'photonPersistentDisk', 'portworxVolume',
      'quobyte', 'rbd', 'scaleIO', 'storageos', 'vsphereVolume'];
    if (!sources.some((k) => s[k])) out.push(['spec', 'a volume source is required (e.g. csi, nfs, hostPath, local)']);
  }

  const name = doc.metadata?.name;
  if (kind === 'APIService' && isObj(spec) && spec.group && spec.version && name !== `${spec.version}.${spec.group}`) {
    out.push(['metadata.name', `must be "${spec.version}.${spec.group}" (version.group)`]);
  }
  if (kind === 'CustomResourceDefinition' && isObj(spec) && spec.group && spec.names?.plural && name !== `${spec.names.plural}.${spec.group}`) {
    out.push(['metadata.name', `must be "${spec.names.plural}.${spec.group}" (plural.group)`]);
  }
  if (kind === 'CustomResourceDefinition' && Array.isArray(spec.versions) && spec.versions.filter((v: any) => v?.storage === true).length !== 1) {
    out.push(['spec.versions', 'exactly one version must have storage: true']);
  }
  if (kind === 'IPAddress' && typeof name === 'string' && !isIP(name)) {
    out.push(['metadata.name', 'must be the IP address itself, e.g. 10.96.0.20']);
  }
  if (kind === 'ClusterRoleBinding' && doc.roleRef?.kind && doc.roleRef.kind !== 'ClusterRole') {
    out.push(['roleRef.kind', 'a ClusterRoleBinding can only reference a ClusterRole']);
  }

  return out;
}

export function formatIssues(file: string, issues: ValidationIssue[]): string {
  return issues.map((i) => `${file}${i.doc ? ` (document ${i.doc + 1})` : ''}: ${i.path || '(root)'}: ${i.message}`).join('\n');
}
