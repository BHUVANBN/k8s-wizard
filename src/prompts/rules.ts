import { Validators } from '../utils/validators.js';

/**
 * Rules the API server enforces that the OpenAPI schema cannot express. They make the generator ask
 * the right questions so its output is accepted by `kubectl apply`, not just structurally valid.
 *
 * `path` is the path of the object owning `field`, with list indexes removed
 * (e.g. "spec.volumeClaimTemplates.spec").
 */
export interface FieldRule {
  kinds: string[];
  path: string;
  field: string;
  /** Ask by default and require a value (optionally depending on answers given so far in the same object). */
  required?: boolean | ((siblings: Record<string, any>) => boolean);
  /** Do not ask at all, depending on answers given so far in the same object. */
  skipIf?: (siblings: Record<string, any>) => boolean;
  /** Restrict a string to these values (shown as a pick list). */
  choices?: string[];
  /** Example shown for map fields. */
  example?: string;
  /** Extra validation for text input. */
  validate?: (value: string) => true | string;
}

const PVC_PATHS = [
  { kinds: ['PersistentVolumeClaim'], path: 'spec' },
  { kinds: ['StatefulSet'], path: 'spec.volumeClaimTemplates.spec' }
];

/** Accepts standard 5-field cron expressions and @-macros, as Kubernetes does. */
export const validateCron = (value: string): true | string => Validators.cron(value);

export const FIELD_RULES: FieldRule[] = [
  // Jobs must not restart with policy Always.
  { kinds: ['Job'], path: 'spec.template.spec', field: 'restartPolicy', required: true, choices: ['Never', 'OnFailure'] },
  { kinds: ['CronJob'], path: 'spec.jobTemplate.spec.template.spec', field: 'restartPolicy', required: true, choices: ['Never', 'OnFailure'] },
  { kinds: ['CronJob'], path: 'spec', field: 'schedule', required: true, validate: validateCron },

  // Services need ports, except ExternalName Services, which need externalName instead.
  { kinds: ['Service'], path: '', field: 'spec', required: true },
  { kinds: ['Service'], path: 'spec', field: 'ports', required: (s) => s.type !== 'ExternalName', skipIf: (s) => s.type === 'ExternalName' },
  { kinds: ['Service'], path: 'spec', field: 'selector', skipIf: (s) => s.type === 'ExternalName' },
  { kinds: ['Service'], path: 'spec', field: 'externalName', required: true, skipIf: (s) => s.type !== 'ExternalName' },

  // PersistentVolumeClaims need access modes and a storage size.
  { kinds: ['PersistentVolumeClaim'], path: '', field: 'spec', required: true },
  ...PVC_PATHS.flatMap(({ kinds, path }) => [
    { kinds, path, field: 'accessModes', required: true },
    { kinds, path, field: 'resources', required: true },
    {
      kinds,
      path: `${path}.resources`,
      field: 'requests',
      required: true,
      example: 'storage=10Gi',
      validate: (v: string) => (/(^|,)\s*storage\s*=/.test(v) ? true : 'Include the volume size, e.g. storage=10Gi')
    },
    { kinds, path: `${path}.resources`, field: 'limits', skipIf: () => true }
  ]),

  // Ingresses need rules (or a default backend); Prefix/Exact paths need a path.
  { kinds: ['Ingress'], path: '', field: 'spec', required: true },
  { kinds: ['Ingress'], path: 'spec', field: 'rules', required: (s) => !s.defaultBackend },
  { kinds: ['Ingress'], path: 'spec.rules', field: 'http', required: true },
  {
    kinds: ['Ingress'],
    path: 'spec.rules.http.paths',
    field: 'path',
    required: (s) => s.pathType !== 'ImplementationSpecific',
    validate: (v) => (v.startsWith('/') ? true : 'Must be an absolute path starting with /, e.g. /api')
  },

  // LimitRange items: type is a fixed set.
  { kinds: ['LimitRange'], path: 'spec.limits', field: 'type', choices: ['Container', 'Pod', 'PersistentVolumeClaim'] }
];

/** Strips list indexes: "spec.rules[0].http" -> "spec.rules.http". */
export function normalizePath(path: string[]): string {
  return path.map((p) => p.replace(/\[\d+\]$/, '')).join('.');
}

export function findRule(kind: string | undefined, path: string[], field: string): FieldRule | undefined {
  if (!kind) return undefined;
  const p = normalizePath(path);
  return FIELD_RULES.find((r) => r.field === field && r.path === p && r.kinds.includes(kind));
}

export function isRuleRequired(rule: FieldRule | undefined, siblings: Record<string, any>): boolean {
  if (!rule?.required) return false;
  return typeof rule.required === 'function' ? rule.required(siblings) : true;
}
