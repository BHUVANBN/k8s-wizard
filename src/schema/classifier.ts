export enum FieldTier {
  Basic = 'basic',
  Advanced = 'advanced',
  /** Server-populated / read-only: never prompted. */
  Hidden = 'hidden'
}

/** Fields that are worth asking about by default wherever they appear. */
const BASIC_FIELDS = new Set([
  'metadata',
  'spec',
  'template',
  'jobTemplate',
  'name',
  'image',
  'replicas',
  'port',
  'ports',
  'containerPort',
  'targetPort',
  'selector',
  'matchLabels',
  'labels',
  'type',
  'schedule',
  'storageClassName',
  'accessModes',
  'resources',
  'requests',
  'limits',
  'host',
  'path',
  'paths',
  'rules',
  'backend',
  'service',
  'number',
  'value'
]);

/** Top-level fields asked by default (resources without a spec keep their content at the root). */
const ROOT_BASIC_FIELDS = new Set([
  'metadata',
  'spec',
  'data',
  'stringData',
  'rules',
  'subjects',
  'roleRef',
  'type'
]);

/** Root metadata: the only ObjectMeta fields asked by default. */
const ROOT_METADATA_BASIC = new Set(['name', 'namespace', 'labels']);

/** ObjectMeta fields that the API server sets. */
const READ_ONLY_METADATA = new Set([
  'creationTimestamp',
  'deletionGracePeriodSeconds',
  'deletionTimestamp',
  'generation',
  'managedFields',
  'resourceVersion',
  'selfLink',
  'uid'
]);

/** JSON-schema keywords that CRD structural schemas do not allow. */
const CRD_FORBIDDEN = new Set(['$ref', '$schema', 'definitions', 'dependencies', 'id', 'patternProperties', 'additionalItems']);

export interface ClassifyOptions {
  /** Whether the parent object's schema lists this field as required. */
  required?: boolean;
  /** Names of all properties of the owning object (used to tell e.g. a PodSpec from a Container). */
  siblings?: string[];
}

/** Last segment of a path without any array index: "containers[0]" -> "containers". */
function segmentName(segment: string | undefined): string {
  return (segment ?? '').replace(/\[\d+\]$/, '');
}

export class FieldClassifier {
  /**
   * @param fieldName the property being classified
   * @param path      path of the object that owns the property ([] for the resource root)
   */
  static classify(fieldName: string, path: string[], options: ClassifyOptions = {}): FieldTier {
    const parent = segmentName(path[path.length - 1]);

    // Root level
    if (path.length === 0) {
      if (fieldName === 'status') return FieldTier.Hidden;
      if (options.required || ROOT_BASIC_FIELDS.has(fieldName)) return FieldTier.Basic;
      return FieldTier.Advanced;
    }

    // ObjectMeta
    if (parent === 'metadata') {
      if (READ_ONLY_METADATA.has(fieldName)) return FieldTier.Hidden;
      if (path.length === 1) {
        return ROOT_METADATA_BASIC.has(fieldName) ? FieldTier.Basic : FieldTier.Advanced;
      }
      // Nested metadata (e.g. a Pod template): only labels matter by default.
      return fieldName === 'labels' ? FieldTier.Basic : FieldTier.Advanced;
    }

    // CRD schemas (JSONSchemaProps): Kubernetes rejects these JSON-schema keywords.
    if (options.siblings?.includes('x-kubernetes-preserve-unknown-fields') && CRD_FORBIDDEN.has(fieldName)) return FieldTier.Hidden;

    if (options.required) return FieldTier.Basic;
    // Pod-level resources (PodSpec.resources) are a niche feature; container resources are not.
    if (fieldName === 'resources' && options.siblings?.includes('containers')) return FieldTier.Advanced;
    if (BASIC_FIELDS.has(fieldName)) return FieldTier.Basic;
    return FieldTier.Advanced;
  }
}
