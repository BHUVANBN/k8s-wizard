import type { K8sSchema } from './loader.js';

/**
 * The Kubernetes swagger (OpenAPI v2) spec carries no `enum` lists: allowed values only appear
 * in free-text descriptions. This table adds them for well-known fields so the generator can
 * offer a pick list and the validator can reject typos.
 *
 * strict: false means the values are suggestions (other values are legal, e.g. custom Secret types).
 * Keys are "<definition name>.<property>"; for list fields the values apply to the items.
 */
export interface KnownEnum {
  values: string[];
  strict: boolean;
}

const core = 'io.k8s.api.core.v1';
const PROTOCOLS = ['TCP', 'UDP', 'SCTP'];
const PULL = ['IfNotPresent', 'Always', 'Never'];
const EFFECTS = ['NoSchedule', 'PreferNoSchedule', 'NoExecute'];
const ACCESS_MODES = ['ReadWriteOnce', 'ReadOnlyMany', 'ReadWriteMany', 'ReadWriteOncePod'];
const strict = (...values: string[]): KnownEnum => ({ values, strict: true });

export const KNOWN_ENUMS: Record<string, KnownEnum> = {
  // Services
  [`${core}.ServiceSpec.type`]: strict('ClusterIP', 'NodePort', 'LoadBalancer', 'ExternalName'),
  [`${core}.ServiceSpec.externalTrafficPolicy`]: strict('Cluster', 'Local'),
  [`${core}.ServiceSpec.internalTrafficPolicy`]: strict('Cluster', 'Local'),
  [`${core}.ServiceSpec.sessionAffinity`]: strict('None', 'ClientIP'),
  [`${core}.ServiceSpec.ipFamilyPolicy`]: strict('SingleStack', 'PreferDualStack', 'RequireDualStack'),
  [`${core}.ServicePort.protocol`]: strict(...PROTOCOLS),
  [`${core}.ContainerPort.protocol`]: strict(...PROTOCOLS),

  // Containers & Pods
  [`${core}.Container.imagePullPolicy`]: strict(...PULL),
  [`${core}.EphemeralContainer.imagePullPolicy`]: strict(...PULL),
  [`${core}.Container.terminationMessagePolicy`]: strict('File', 'FallbackToLogsOnError'),
  [`${core}.PodSpec.restartPolicy`]: strict('Always', 'OnFailure', 'Never'),
  [`${core}.PodSpec.dnsPolicy`]: strict('ClusterFirst', 'ClusterFirstWithHostNet', 'Default', 'None'),
  [`${core}.PodSpec.preemptionPolicy`]: strict('PreemptLowerPriority', 'Never'),
  [`${core}.HTTPGetAction.scheme`]: strict('HTTP', 'HTTPS'),
  [`${core}.VolumeMount.mountPropagation`]: strict('None', 'HostToContainer', 'Bidirectional'),
  [`${core}.PodSecurityContext.fsGroupChangePolicy`]: strict('OnRootMismatch', 'Always'),
  [`${core}.SeccompProfile.type`]: strict('RuntimeDefault', 'Localhost', 'Unconfined'),

  // Scheduling
  [`${core}.Toleration.operator`]: strict('Equal', 'Exists'),
  [`${core}.Toleration.effect`]: strict(...EFFECTS),
  [`${core}.Taint.effect`]: strict(...EFFECTS),
  [`${core}.NodeSelectorRequirement.operator`]: strict('In', 'NotIn', 'Exists', 'DoesNotExist', 'Gt', 'Lt'),
  [`${core}.TopologySpreadConstraint.whenUnsatisfiable`]: strict('DoNotSchedule', 'ScheduleAnyway'),
  ['io.k8s.apimachinery.pkg.apis.meta.v1.LabelSelectorRequirement.operator']: strict('In', 'NotIn', 'Exists', 'DoesNotExist'),

  // Storage
  [`${core}.PersistentVolumeClaimSpec.accessModes`]: strict(...ACCESS_MODES),
  [`${core}.PersistentVolumeSpec.accessModes`]: strict(...ACCESS_MODES),
  [`${core}.PersistentVolumeClaimSpec.volumeMode`]: strict('Filesystem', 'Block'),
  [`${core}.PersistentVolumeSpec.volumeMode`]: strict('Filesystem', 'Block'),
  [`${core}.PersistentVolumeSpec.persistentVolumeReclaimPolicy`]: strict('Retain', 'Delete', 'Recycle'),
  ['io.k8s.api.storage.v1.StorageClass.reclaimPolicy']: strict('Delete', 'Retain'),
  ['io.k8s.api.storage.v1.StorageClass.volumeBindingMode']: strict('Immediate', 'WaitForFirstConsumer'),

  // Config
  [`${core}.Secret.type`]: {
    values: [
      'Opaque',
      'kubernetes.io/tls',
      'kubernetes.io/dockerconfigjson',
      'kubernetes.io/basic-auth',
      'kubernetes.io/ssh-auth',
      'kubernetes.io/service-account-token'
    ],
    strict: false
  },

  // Workloads
  ['io.k8s.api.apps.v1.DeploymentStrategy.type']: strict('RollingUpdate', 'Recreate'),
  ['io.k8s.api.apps.v1.StatefulSetUpdateStrategy.type']: strict('RollingUpdate', 'OnDelete'),
  ['io.k8s.api.apps.v1.StatefulSetSpec.podManagementPolicy']: strict('OrderedReady', 'Parallel'),
  ['io.k8s.api.apps.v1.DaemonSetUpdateStrategy.type']: strict('RollingUpdate', 'OnDelete'),
  ['io.k8s.api.batch.v1.CronJobSpec.concurrencyPolicy']: strict('Allow', 'Forbid', 'Replace'),
  ['io.k8s.api.batch.v1.JobSpec.completionMode']: strict('NonIndexed', 'Indexed'),

  // Networking
  ['io.k8s.api.networking.v1.HTTPIngressPath.pathType']: strict('Prefix', 'Exact', 'ImplementationSpecific'),
  ['io.k8s.api.networking.v1.NetworkPolicySpec.policyTypes']: strict('Ingress', 'Egress'),
  ['io.k8s.api.networking.v1.NetworkPolicyPort.protocol']: strict(...PROTOCOLS),

  // Autoscaling
  ['io.k8s.api.autoscaling.v2.MetricSpec.type']: strict('Resource', 'Pods', 'Object', 'External', 'ContainerResource'),
  ['io.k8s.api.autoscaling.v2.MetricTarget.type']: strict('Utilization', 'Value', 'AverageValue'),

  // Certificates
  ['io.k8s.api.certificates.v1.CertificateSigningRequestSpec.usages']: strict(
    'digital signature', 'key encipherment', 'client auth', 'server auth', 'signing', 'content commitment',
    'key agreement', 'data encipherment', 'cert sign', 'crl sign', 'encipher only', 'decipher only', 'any',
    'code signing', 'email protection', 's/mime', 'ipsec end system', 'ipsec tunnel', 'ipsec user',
    'timestamping', 'ocsp signing', 'microsoft sgc', 'netscape sgc'
  ),

  // Discovery, flow control, resource claims
  ['io.k8s.api.discovery.v1.EndpointSlice.addressType']: strict('IPv4', 'IPv6', 'FQDN'),
  ['io.k8s.api.flowcontrol.v1.PriorityLevelConfigurationSpec.type']: strict('Limited', 'Exempt'),
  ['io.k8s.api.flowcontrol.v1.LimitResponse.type']: strict('Queue', 'Reject'),
  ['io.k8s.api.resource.v1.DeviceTaint.effect']: strict('NoSchedule', 'NoExecute', 'None'),
  ['io.k8s.api.resource.v1beta2.DeviceTaint.effect']: strict('NoSchedule', 'NoExecute', 'None'),

  // Admission control
  ['io.k8s.api.admissionregistration.v1.ValidatingAdmissionPolicyBindingSpec.validationActions']: strict('Deny', 'Warn', 'Audit'),
  ['io.k8s.api.admissionregistration.v1.ValidatingAdmissionPolicySpec.failurePolicy']: strict('Fail', 'Ignore'),
  ['io.k8s.api.admissionregistration.v1.MutatingAdmissionPolicySpec.failurePolicy']: strict('Fail', 'Ignore'),
  ['io.k8s.api.admissionregistration.v1.MutatingAdmissionPolicySpec.reinvocationPolicy']: strict('Never', 'IfNeeded'),
  ['io.k8s.api.admissionregistration.v1.Mutation.patchType']: strict('ApplyConfiguration', 'JSONPatch'),
  ['io.k8s.api.admissionregistration.v1.MatchResources.matchPolicy']: strict('Equivalent', 'Exact'),
  ['io.k8s.api.admissionregistration.v1.MutatingWebhook.failurePolicy']: strict('Fail', 'Ignore'),
  ['io.k8s.api.admissionregistration.v1.MutatingWebhook.sideEffects']: strict('None', 'NoneOnDryRun'),
  ['io.k8s.api.admissionregistration.v1.MutatingWebhook.reinvocationPolicy']: strict('Never', 'IfNeeded'),
  ['io.k8s.api.admissionregistration.v1.MutatingWebhook.matchPolicy']: strict('Equivalent', 'Exact'),
  ['io.k8s.api.admissionregistration.v1.ValidatingWebhook.failurePolicy']: strict('Fail', 'Ignore'),
  ['io.k8s.api.admissionregistration.v1.ValidatingWebhook.sideEffects']: strict('None', 'NoneOnDryRun'),
  ['io.k8s.api.admissionregistration.v1.ValidatingWebhook.matchPolicy']: strict('Equivalent', 'Exact'),
  ['io.k8s.api.admissionregistration.v1.RuleWithOperations.operations']: strict('CREATE', 'UPDATE', 'DELETE', 'CONNECT', '*'),
  ['io.k8s.api.admissionregistration.v1.NamedRuleWithOperations.operations']: strict('CREATE', 'UPDATE', 'DELETE', 'CONNECT', '*'),

  // CustomResourceDefinitions
  ['io.k8s.apiextensions-apiserver.pkg.apis.apiextensions.v1.CustomResourceDefinitionSpec.scope']: strict('Namespaced', 'Cluster'),
  ['io.k8s.apiextensions-apiserver.pkg.apis.apiextensions.v1.JSONSchemaProps.type']: strict('object', 'array', 'string', 'integer', 'number', 'boolean'),

  // RBAC
  ['io.k8s.api.rbac.v1.Subject.kind']: strict('User', 'Group', 'ServiceAccount'),
  ['io.k8s.api.rbac.v1.RoleRef.kind']: strict('Role', 'ClusterRole')
};

/** Marker on a field whose enum values are suggestions only. */
export const OPEN_ENUM = 'x-k8s-wizard-open-enum';

/**
 * Adds the known enums to a loaded schema (in place). Fields that already declare an enum,
 * or that this schema version does not have, are left untouched. Returns the keys applied.
 */
export function applyKnownEnums(schema: K8sSchema): string[] {
  const applied: string[] = [];
  for (const [key, known] of Object.entries(KNOWN_ENUMS)) {
    const dot = key.lastIndexOf('.');
    const prop = schema.definitions[key.slice(0, dot)]?.properties?.[key.slice(dot + 1)];
    if (!prop) continue;
    const target = prop.type === 'array' ? prop.items : prop;
    if (!target || target.type !== 'string' || target.enum) continue;
    target.enum = [...known.values];
    if (!known.strict) target[OPEN_ENUM] = true;
    applied.push(key);
  }
  return applied;
}
