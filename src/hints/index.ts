export interface Hint {
  summary: string;
  details: string;
}

export const RESOURCE_HINTS: Record<string, Hint> = {
  'Deployment': {
    summary: 'A Deployment manages a set of identical Pods and handles rolling updates automatically.',
    details: 'Use this for stateless applications. It ensures that the specified number of pod replicas are running at any given time. It handles updates by creating new pods and slowly terminating the old ones.'
  },
  'Service': {
    summary: 'A Service is an abstract way to expose an application running on a set of Pods.',
    details: 'Kubernetes Pods are ephemeral. Services provide a stable IP address and DNS name to reach them. Common types: ClusterIP (internal), NodePort (external via port), LoadBalancer (external via cloud LB).'
  },
  'Pod': {
    summary: 'A Pod is the smallest deployable unit in Kubernetes.',
    details: 'A Pod represents a single instance of a running process. It can contain one or more containers that share storage and network resources.'
  },
  'Namespace': {
    summary: 'Namespaces provide a mechanism for isolating groups of resources.',
    details: 'Use namespaces to divide cluster resources between multiple users or teams. Default namespace is "default".'
  },
  'Secret': {
    summary: 'Secrets store sensitive data like passwords, tokens, or keys.',
    details: 'Secrets are similar to ConfigMaps but specifically intended for confidential data. They are stored unencrypted in etcd by default unless cluster encryption is enabled.'
  },
  'StatefulSet': {
    summary: 'Manages stateful applications with unique network and storage identities.',
    details: 'For databases or ordered tasks. Pods are named sequentially (db-0, db-1) and survive rescheduling.'
  },
  'CronJob': {
    summary: 'Runs Jobs on a repeating schedule (like crontab).',
    details: 'Uses the Unix cron format (* * * * *). Great for daily backups or repetitive maintenance.'
  },
  'ConfigMap': {
    summary: 'Stores non-secret configuration as key/value pairs for Pods to consume.',
    details: 'Mount it as files or expose keys as environment variables. Values must be strings.'
  },
  'Job': {
    summary: 'Runs Pods until a task completes successfully.',
    details: 'Use for one-off work such as migrations. Set backoffLimit to control retries.'
  },
  'DaemonSet': {
    summary: 'Runs one copy of a Pod on every (matching) node.',
    details: 'Typical for log collectors, node monitoring agents and CNI/storage plugins.'
  },
  'PersistentVolumeClaim': {
    summary: 'Requests storage (size + access mode) that Pods can mount.',
    details: 'Set spec.resources.requests.storage (e.g. storage=10Gi) and accessModes. A StorageClass provisions the volume.'
  },
  'HorizontalPodAutoscaler': {
    summary: 'Scales a Deployment/StatefulSet based on CPU, memory or custom metrics.',
    details: 'Requires metrics-server. The target workload must set resource requests for utilization targets to work.'
  },
  'NetworkPolicy': {
    summary: 'Firewall rules for Pod traffic, selected by labels.',
    details: 'Only enforced if your CNI supports it (Calico, Cilium, ...). An empty podSelector selects all Pods in the namespace.'
  },
  'ServiceAccount': {
    summary: 'An identity for processes running in Pods.',
    details: 'Bind Roles to it with a RoleBinding to grant API permissions.'
  },
  'Role': {
    summary: 'A set of namespaced API permissions (verbs on resources).',
    details: 'Grant it to users or ServiceAccounts with a RoleBinding. Use ClusterRole for cluster-wide permissions.'
  },
  'Ingress': {
    summary: 'Manages external access to Services, typically HTTP.',
    details: 'Requires an Ingress Controller like NGINX. Provides TLS termination and path-based routing.'
  }
};

export const FIELD_HINTS: Record<string, Hint> = {
  'replicas': {
    summary: 'Number of desired pods to run.',
    details: 'Standard practice is to have at least 2 or 3 replicas for high availability.'
  },
  'livenessProbe': {
    summary: 'Checks if the container is still running.',
    details: 'If the liveness probe fails, Kubernetes will kill the container and it will be subjected to its restart policy.'
  },
  'readinessProbe': {
    summary: 'Checks if the container is ready to service requests.',
    details: 'If the readiness probe fails, the endpoint controller removes the Pod\'s IP address from the endpoints of all Services that match the Pod.'
  },
  'resources': {
    summary: 'CPU and memory limits/requests.',
    details: 'Requests are what the container is guaranteed. Limits are the maximum it can consume.'
  },
  'selector': {
    summary: 'Defines how the controller finds Pods to manage.',
    details: 'Must match the labels in the Pod template metadata. This is a critical field for Deployments.'
  },
  'storageClassName': {
    summary: 'Specifies which StorageClass to use for dynamic provisioning.',
    details: 'Common values depend on your cloud provider (e.g., "standard", "gp2", "fast").'
  }
};

export function getHint(key: string): Hint | undefined {
  return RESOURCE_HINTS[key] || FIELD_HINTS[key];
}
