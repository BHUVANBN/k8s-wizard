import type { K8sSchema } from './loader.js';

export interface ResourceType {
  kind: string;
  group: string;
  version: string;
  apiVersion: string;
  defName: string;
  stability: 'stable' | 'beta' | 'alpha';
  /** True for the version kubectl would normally pick for this kind. */
  preferred: boolean;
}

const OBJECT_META_REF = '#/definitions/io.k8s.apimachinery.pkg.apis.meta.v1.ObjectMeta';

/**
 * Kinds that are API calls, sub-resources or system-created objects rather than things you write YAML for,
 * with the reason shown when someone asks for them by name.
 */
export const NON_MANIFEST_KINDS: Record<string, string> = {
  Binding: 'a scheduler sub-resource (pods/binding), created by the scheduler',
  ComponentStatus: 'a read-only status API (deprecated)',
  Eviction: 'a pods/eviction sub-resource; use "kubectl drain" or "kubectl evict"',
  Scale: 'a sub-resource; use "kubectl scale"',
  TokenRequest: 'a serviceaccounts/token sub-resource; use "kubectl create token"',
  TokenReview: 'an API query, not a stored object',
  SubjectAccessReview: 'an API query, not a stored object; use "kubectl auth can-i --as=<user>"',
  LocalSubjectAccessReview: 'an API query, not a stored object; use "kubectl auth can-i -n <namespace> --as=<user>"',
  SelfSubjectAccessReview: 'an API query, not a stored object; use "kubectl auth can-i"',
  SelfSubjectRulesReview: 'an API query, not a stored object; use "kubectl auth can-i --list"',
  SelfSubjectReview: 'an API query, not a stored object; use "kubectl auth whoami"',
  PodCertificateRequest: 'created by the kubelet for pods that request certificates, not by users'
};

/** Ranks a Kubernetes API version: v1 > v2 ... stable > beta > alpha, higher numbers first. */
export function versionRank(version: string): number {
  const m = /^v(\d+)(?:(alpha|beta)(\d+))?$/.exec(version);
  if (!m) return -1;
  const major = Number(m[1]);
  const level = m[2] === 'alpha' ? 0 : m[2] === 'beta' ? 1 : 2;
  const minor = m[3] ? Number(m[3]) : 0;
  return level * 1_000_000 + major * 1_000 + minor;
}

function stabilityOf(version: string): ResourceType['stability'] {
  if (version.includes('alpha')) return 'alpha';
  if (version.includes('beta')) return 'beta';
  return 'stable';
}

export class SchemaResolver {
  private resourceCache: ResourceType[] | undefined;

  constructor(private schema: K8sSchema) {}

  resolve(ref: string): any {
    if (!ref.startsWith('#/')) {
      throw new Error(`Invalid reference: ${ref}`);
    }

    const parts = ref.split('/').slice(1);
    let current: any = this.schema;

    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        throw new Error(`Could not resolve reference: ${ref} (part: ${part})`);
      }
    }

    return current;
  }

  /** Follows `$ref` chains until a concrete definition is reached. */
  deref(def: any): any {
    let current = def;
    let guard = 0;
    while (current && current.$ref && guard++ < 20) {
      const resolved = this.resolve(current.$ref);
      // Keep the field-level description if the referenced type has none.
      current = current.description && !resolved.description ? { ...resolved, description: current.description } : resolved;
    }
    return current;
  }

  getDefinition(name: string): any {
    return this.schema.definitions[name];
  }

  /** Finds the definition for an exact kind + apiVersion (e.g. "Ingress", "networking.k8s.io/v1"). */
  findResourceDefinition(kind: string, apiVersion: string): string | undefined {
    const versionParts = apiVersion.split('/');
    const group = versionParts.length > 1 ? versionParts[0] : '';
    const version = versionParts.length > 1 ? versionParts[1] : versionParts[0];

    for (const defName in this.schema.definitions) {
      const gvks = this.schema.definitions[defName]['x-kubernetes-group-version-kind'];
      if (!Array.isArray(gvks) || gvks.length !== 1) continue;
      const gvk = gvks[0];
      if (gvk.kind === kind && gvk.version === version && (gvk.group || '') === group) {
        return defName;
      }
    }
    return undefined;
  }

  /**
   * Resolves what a user typed into a definition name. Accepts:
   *  - a full definition name: io.k8s.api.apps.v1.Deployment
   *  - kind/apiVersion: "Ingress@networking.k8s.io/v1" or "HorizontalPodAutoscaler@autoscaling/v2"
   *  - just a kind, case-insensitive: "deployment" (picks the preferred, most stable version)
   */
  findResourceByName(name: string): string | undefined {
    const trimmed = name.trim();
    if (this.schema.definitions[trimmed]) return trimmed;

    const [kindPart, apiVersion] = trimmed.split('@');
    const kind = (kindPart ?? '').toLowerCase();
    const matches = this.getAllResourceTypes().filter(
      (r) => r.kind.toLowerCase() === kind && (!apiVersion || r.apiVersion === apiVersion)
    );
    if (matches.length === 0) return undefined;
    return (matches.find((m) => m.preferred) ?? matches[0])!.defName;
  }

  /** All resource kinds you can write a manifest for, sorted by kind then best version first. */
  getAllResourceTypes(): ResourceType[] {
    if (this.resourceCache) return this.resourceCache;

    const resources: ResourceType[] = [];
    for (const defName in this.schema.definitions) {
      const def = this.schema.definitions[defName];
      const gvks = def['x-kubernetes-group-version-kind'];
      // Shared meta types (DeleteOptions, WatchEvent, ...) carry many GVKs.
      if (!Array.isArray(gvks) || gvks.length !== 1) continue;
      const gvk = gvks[0];
      if (!gvk?.kind || gvk.kind.endsWith('List') || gvk.kind in NON_MANIFEST_KINDS) continue;
      // Only real objects with ObjectMeta (excludes Status, APIGroup, ...).
      if (def.properties?.metadata?.$ref !== OBJECT_META_REF) continue;

      const group = gvk.group || '';
      resources.push({
        kind: gvk.kind,
        group,
        version: gvk.version,
        apiVersion: group ? `${group}/${gvk.version}` : gvk.version,
        defName,
        stability: stabilityOf(gvk.version),
        preferred: false
      });
    }

    resources.sort(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        versionRank(b.version) - versionRank(a.version) ||
        // core group first, then shorter (more canonical) groups
        (a.group === '' ? -1 : b.group === '' ? 1 : a.group.length - b.group.length)
    );

    const seen = new Set<string>();
    for (const r of resources) {
      if (!seen.has(r.kind)) {
        r.preferred = true;
        seen.add(r.kind);
      }
    }

    this.resourceCache = resources;
    return resources;
  }
}
