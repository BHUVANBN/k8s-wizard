import { describe, it, expect, vi, beforeAll } from 'vitest';
import { stripAnsi, hasSchema } from '../helpers.js';
import { execFileSync } from 'child_process';
import os from 'os';
import nodePath from 'path';
import nodeFs from 'fs';

/**
 * A simulated user that answers every prompt the way a person would:
 *  - minimal mode: press Enter wherever allowed, type a plausible value where the prompt insists;
 *  - full mode: also opt into every optional field down to `fullDepth` and fill it in.
 * Every answer is passed through the prompt's own validate() first, exactly like inquirer does.
 */
let mode: 'minimal' | 'full' = 'minimal';
let fullDepth = 2;
let promptCount = 0;
const mapKeysSeen = new Set<string>();
const MAX_PROMPTS = 20000;

const TEXT_CANDIDATES = ['a1', 'k1=v1', 'storage=1Gi', 'cpu=1', '1', '/a', '@daily'];

/** Realistic answers for fields whose format the generator checks (what a person would type). */
const FIELD_ANSWERS: Record<string, string[]> = {
  name: ['a1', '10.96.0.20'], // IPAddress objects are named after their IP
  group: ['stable.example.com'],
  version: ['v1'],
  signerName: ['example.com/signer'],
  controller: ['example.com/ingress-controller'],
  cidrs: ['10.200.0.0/16'],
  plural: ['widgets'],
  singular: ['widget'],
  kind: ['Widget'],
  listKind: ['WidgetList']
};

/** Real PEM material for certificate fields, created with openssl when available. */
const pemFiles: Record<string, string> = {};
function makePemFiles() {
  try {
    const p = nodePath;
    const fs2 = nodeFs;
    const dir = fs2.mkdtempSync(p.join(os.tmpdir(), 'k8sw-pem-'));
    const key = p.join(dir, 'key.pem'), cert = p.join(dir, 'cert.pem'), csr = p.join(dir, 'csr.pem');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=test-ca'], { stdio: 'ignore' });
    execFileSync('openssl', ['req', '-new', '-key', key, '-out', csr, '-subj', '/CN=test-user'], { stdio: 'ignore' });
    pemFiles.trustBundle = `@${cert}`;
    pemFiles.request = `@${csr}`;
  } catch {
    // openssl missing: certificate kinds fall back to generic answers
  }
}

function pathDepth(message: string): number {
  const m = /optional fields of (.+?)\?/.exec(message);
  if (!m || !m[1]!.includes('.') && !m[1]!.includes('[')) return m && /^[a-z]/.test(m[1]!) ? 1 : 0;
  return m[1]!.split(/\.|\[/).length;
}

async function firstValid(candidates: any[], validate?: (v: any) => any): Promise<any> {
  for (const c of candidates) {
    const r = validate ? await validate(c) : true;
    if (r === true) return c;
  }
  throw new Error(`no acceptable answer among ${JSON.stringify(candidates)}`);
}

async function respond(type: string, config: any): Promise<any> {
  if (++promptCount > MAX_PROMPTS) throw new Error('too many prompts (possible infinite loop); last: ' + stripAnsi(String(config.message)));
  const message = stripAnsi(String(config.message));
  const full = mode === 'full';

  switch (type) {
    case 'input': {
      // Loops: list items and map keys get one entry, then Enter to finish.
      const idx = /\[(\d+)\]$/.exec(message);
      if (idx && Number(idx[1]) > 0) return firstValid(['', ...TEXT_CANDIDATES], config.validate);
      const field = (message.split(/[\s*]/)[0] ?? '').replace(/\[\d+\]$/, '');
      if (field === 'expression') {
        // CEL: apply configurations must build an Object, JSON patches a list, everything else a bool.
        const cel = /apply configuration/i.test(message) ? 'Object{}' : /JSON ?patch/i.test(message) ? '[]' : 'true';
        return firstValid([cel], config.validate);
      }
      const known = [...(pemFiles[field] ? [pemFiles[field]!] : []), ...(FIELD_ANSWERS[field] ?? [])];
      if (known.length) {
        try {
          return await firstValid(known, config.validate);
        } catch {
          // fall through to generic answers
        }
      }
      if (/ key$/.test(message)) {
        // One entry per map, then Enter to finish.
        const first = !mapKeysSeen.has(message);
        mapKeysSeen.add(message);
        return firstValid([first ? 'k1' : '', ''], config.validate);
      }
      const order = full ? [config.default ?? 'a1', ...TEXT_CANDIDATES, ''] : [config.default ?? '', ...TEXT_CANDIDATES];
      return firstValid(order, config.validate);
    }
    case 'number': {
      const order = full ? [1, 80, undefined] : [config.default, undefined, 1, 80];
      return firstValid(order, config.validate);
    }
    case 'confirm':
      if (/^Add an item to/.test(message)) return full;
      return config.default ?? false;
    case 'select': {
      const choices = config.choices.filter((c: any) => c && 'value' in c);
      const real = choices.filter((c: any) => typeof c.value !== 'symbol');
      if (full && real.length) return real[0].value;
      return choices[0].value;
    }
    case 'checkbox': {
      const values = config.choices.map((c: any) => c.value);
      if (/optional fields of/.test(message)) return full && pathDepth(message) <= fullDepth ? values : [];
      return config.required || full ? values.slice(0, 1) : [];
    }
    default:
      throw new Error(`unexpected prompt ${type}: ${message}`);
  }
}

vi.mock('@inquirer/prompts', () => ({
  input: (c: any) => respond('input', c),
  number: (c: any) => respond('number', c),
  confirm: (c: any) => respond('confirm', c),
  select: (c: any) => respond('select', c),
  checkbox: (c: any) => respond('checkbox', c),
  search: (c: any) => respond('search', c),
  Separator: class {}
}));

const { PromptEngine } = await import('../../src/prompts/engine.js');
const { SchemaResolver } = await import('../../src/schema/resolver.js');
const { loadSchema } = await import('../../src/schema/loader.js');
const { ManifestValidator, formatIssues } = await import('../../src/schema/validator.js');
const { YamlBuilder } = await import('../../src/builder/yaml-builder.js');
const { buildStack } = await import('../../src/commands/stack.js');
const fs = await import('fs');
const pathMod = await import('path');

/** When set, realistic sample manifests are written here for scripts/cluster-check.sh. */
const SAMPLES_DIR = process.env.K8S_WIZARD_SAMPLES_DIR;

/** Names that satisfy kind-specific naming rules of the API server. */
function sampleName(kind: string, doc: any): string {
  if (kind === 'APIService' || kind === 'CustomResourceDefinition') return doc.metadata.name; // derived by the generator
  if (kind === 'IPAddress') return '10.96.0.20';
  return `sample-${kind.toLowerCase()}`;
}

const FULL_KINDS = [
  'Pod', 'Deployment', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob', 'Service', 'Ingress', 'ConfigMap', 'Secret',
  'PersistentVolumeClaim', 'PersistentVolume', 'StorageClass', 'Namespace', 'ServiceAccount', 'Role', 'RoleBinding',
  'HorizontalPodAutoscaler', 'NetworkPolicy', 'PodDisruptionBudget', 'ResourceQuota', 'LimitRange'
];

describe.skipIf(!hasSchema)('Every resource kind through the generator', () => {
  let resolver: InstanceType<typeof SchemaResolver>;
  let validator: InstanceType<typeof ManifestValidator>;

  beforeAll(async () => {
    makePemFiles();
    resolver = new SchemaResolver(await loadSchema({ autoDownload: false }));
    validator = new ManifestValidator(resolver);
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  async function generate(defName: string) {
    promptCount = 0;
    mapKeysSeen.clear();
    const result = await new PromptEngine(resolver).promptResource(defName);
    // Must survive a YAML round trip and validate cleanly.
    const issues = validator.validateText(YamlBuilder.build(result));
    return { result, issues, prompts: promptCount };
  }

  it('minimal answers produce a valid manifest for every built-in kind', async () => {
    mode = 'minimal';
    const failures: string[] = [];
    const kinds = resolver.getAllResourceTypes().filter((r) => r.preferred);
    expect(kinds.length).toBeGreaterThan(50);
    for (const r of kinds) {
      try {
        const { issues } = await generate(r.defName);
        if (issues.length) failures.push(formatIssues(r.kind, issues));
      } catch (e: any) {
        failures.push(`${r.kind}: crashed: ${e.message}`);
      }
    }
    expect(failures, failures.join('\n')).toEqual([]);
  }, 60_000);

  it.runIf(!!SAMPLES_DIR)('writes sample manifests for a server-side check', { timeout: 60_000 }, async () => {
    mode = 'minimal';
    fs.mkdirSync(SAMPLES_DIR!, { recursive: true });
    // Only kinds whose minimal form is meaningful on its own (no external references required).
    const common = ['Pod', 'Deployment', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob', 'Service', 'ConfigMap', 'Secret',
      'PersistentVolumeClaim', 'Namespace', 'ServiceAccount', 'Role', 'RoleBinding', 'HorizontalPodAutoscaler',
      'NetworkPolicy', 'PodDisruptionBudget', 'ResourceQuota', 'LimitRange', 'Ingress', 'StorageClass'];
    // K8S_WIZARD_SAMPLES_ALL=1: every built-in kind (preferred version), not just the common ones.
    const kinds = process.env.K8S_WIZARD_SAMPLES_ALL
      ? resolver.getAllResourceTypes().filter((r) => r.preferred).map((r) => r.kind)
      : common;
    for (const kind of kinds) {
      const { result } = await generate(resolver.findResourceByName(kind)!);
      result.metadata.name = sampleName(kind, result);
      fs.writeFileSync(pathMod.join(SAMPLES_DIR!, `${kind.toLowerCase()}.yaml`), YamlBuilder.build(result));
    }
    const stack = buildStack({
      name: 'sample-stack', image: 'nginx:1.27', containerPort: 80, replicas: 2, serviceType: 'NodePort', servicePort: 80,
      resources: { cpuRequest: '100m', memoryRequest: '128Mi', memoryLimit: '256Mi' }, httpProbePath: '/',
      ingress: { host: 'stack.example.com', path: '/', ingressClassName: 'nginx', tlsSecretName: 'stack-tls' }
    });
    fs.writeFileSync(pathMod.join(SAMPLES_DIR!, 'stack.yaml'), YamlBuilder.build(stack));
  });

  it.each(FULL_KINDS)('%s with every optional field near the top filled in is valid', async (kind) => {
    mode = 'full';
    fullDepth = kind === 'Pod' ? 2 : 3;
    const defName = resolver.findResourceByName(kind)!;
    const { result, issues, prompts } = await generate(defName);
    expect(issues, formatIssues(kind, issues)).toEqual([]);
    expect(prompts).toBeGreaterThan(10);
    if (!['APIService', 'CustomResourceDefinition'].includes(kind)) expect(result.metadata.name).toBe('a1');
  }, 60_000);
});
