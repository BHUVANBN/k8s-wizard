export const CURRICULUM = {
    root: [
        'ch-arch',
        'ch-setup',
        'ch-kubectl',
        'ch-yaml',
        'ch-ns',
        'ch-pods',
        'ch-workloads',
        'ch-services',
        'ch-ingress',
        'ch-np',
        'ch-storage',
        'ch-config',
        'ch-res-mgmt',
        'ch-security',
        'ch-scheduling',
        'ch-autoscaling',
        'ch-extending',
        'ch-debugging',
        'ch-production'
    ],
    topics: {
        // --- 01: ARCHITECTURE ---
        'ch-arch': {
            id: 'ch-arch',
            title: '01 — Architecture',
            type: 'chapter',
            body: 'Kubernetes follows a client-server architecture. The cluster consists of a Control Plane (the brain) and multiple Worker Nodes (the muscles).',
            children: ['arch-cp', 'arch-dp']
        },
        'arch-cp': {
            id: 'arch-cp',
            title: 'Control Plane (Master)',
            type: 'topic',
            body: 'The Control Plane maintains the desired state of the cluster.\n- kube-apiserver: Front door to the cluster, exposes the REST API. Stateless and scalable.\n- etcd: Distributed key-value store. The ONLY place K8s stores state. Backup this regularly!\n- kube-scheduler: Watches for unscheduled pods and assigns them to nodes based on filtering and scoring.\n- kube-controller-manager: Runs built-in controllers (Deployment, Node, Job) in a reconciliation loop.\n- cloud-controller-manager: Bridges to cloud provider APIs (AWS, GCP, etc.).'
        },
        'arch-dp': {
            id: 'arch-dp',
            title: 'Data Plane (Worker Nodes)',
            type: 'topic',
            body: 'Where containers actually run.\n- kubelet: Agent on every node, ensuring containers match PodSpecs. Talks to runtime via CRI.\n- kube-proxy: Maintains network rules (iptables/ipvs) for service routing.\n- Container Runtime: Runs containers (containerd, CRI-O). Docker is no longer directly supported.\n- CNI Plugin: Container Network Interface (Calico, Cilium, etc.) providing pod networking.'
        },
        // --- 02: CLUSTER SETUP ---
        'ch-setup': {
            id: 'ch-setup',
            title: '02 — Cluster Setup',
            type: 'chapter',
            body: 'Ways to create and manage a Kubernetes cluster, from local dev to production.',
            children: ['setup-tools']
        },
        'setup-tools': {
            id: 'setup-tools',
            title: 'Cluster Creation Tools',
            type: 'topic',
            body: '1. Minikube: Local single-node cluster (best for learning). Use: minikube start --driver=docker.\n2. Kind: Kubernetes in Docker. Great for multi-node local testing and CI.\n3. Kubeadm: The standard tool to bootstrap production clusters on bare metal or VMs.\n4. Managed: EKS (AWS), GKE (GCP), AKS (Azure) - the provider manages the control plane for you.'
        },
        // --- 03: KUBECTL ---
        'ch-kubectl': {
            id: 'ch-kubectl',
            title: '03 — kubectl CLI',
            type: 'chapter',
            body: 'The primary command-line tool for interacting with the cluster API.',
            children: ['kubectl-basic', 'kubectl-advanced', 'kubectl-patterns']
        },
        'kubectl-basic': {
            id: 'kubectl-basic',
            title: 'Basic Commands',
            type: 'topic',
            body: 'kubectl get nodes / pods / svc / all\nkubectl describe <res> <name> (Show events!)\nkubectl logs <pod> [-f] [-c container]\nkubectl apply -f manifest.yaml (Declarative)\nkubectl create -f manifest.yaml (Imperative)'
        },
        'kubectl-advanced': {
            id: 'kubectl-advanced',
            title: 'Advanced Operations',
            type: 'topic',
            body: 'kubectl exec -it <pod> -- /bin/bash\nkubectl port-forward <pod> <local>:<remote>\nkubectl rollout status/history/undo deployment/<name>\nkubectl auth can-i <verb> <res> --as <user>\nkubectl top nodes/pods (requires metrics-server)'
        },
        'kubectl-patterns': {
            id: 'kubectl-patterns',
            title: 'Useful CLI Patterns',
            type: 'topic',
            body: 'JSONPath: kubectl get pods -o jsonpath="{.items[*].metadata.name}"\nCustom Columns: -o custom-columns=NAME:.metadata.name,IP:.status.podIP\nDry-Run: --dry-run=client -o yaml > file.yaml\nForce Restart: kubectl rollout restart deployment/name\nCordon/Drain: Mark nodes unschedulable or evict pods for maintenance.'
        },
        // --- 04: YAML & MANIFESTS ---
        'ch-yaml': {
            id: 'ch-yaml',
            title: '04 — YAML Manifests',
            type: 'chapter',
            body: 'Declarative configuration files that define the desired state.',
            children: ['yaml-anatomy']
        },
        'yaml-anatomy': {
            id: 'yaml-anatomy',
            title: 'Manifest Structure',
            type: 'topic',
            body: 'Mandatory fields:\n- apiVersion: Group/Version (e.g., apps/v1)\n- kind: Resource type (e.g., Deployment)\n- metadata: name, labels, annotations\n- spec: Desired state configuration\n- status: Actual state (read-only, set by K8s)',
            yaml: `apiVersion: v1
kind: Pod
metadata:
  name: example
spec:
  containers:
  - name: nginx
    image: nginx`
        },
        // --- 05: NAMESPACES ---
        'ch-ns': {
            id: 'ch-ns',
            title: '05 — Namespaces',
            type: 'chapter',
            body: 'Virtual isolation and resource grouping within a cluster.',
            children: ['ns-basics']
        },
        'ns-basics': {
            id: 'ns-basics',
            title: 'Logical Isolation',
            type: 'topic',
            body: 'Namespaces divide cluster resources among multiple users/teams.\nDefault namespaces:\n- default: For user resources\n- kube-system: For K8s system components\n- kube-public: Publicly readable info\n- kube-node-lease: Node heartbeat data.'
        },
        // --- 06: PODS ---
        'ch-pods': {
            id: 'ch-pods',
            title: '06 — Pods Deep Dive',
            type: 'chapter',
            body: 'Pods are the smallest deployable units. Containers in a pod share network (same IP) and storage.',
            children: ['pods-init', 'pods-sidecar', 'pods-ephemeral', 'pods-lifecycle', 'pods-resources', 'pods-probes']
        },
        'pods-init': {
            id: 'pods-init',
            title: 'Init Containers',
            type: 'topic',
            body: 'Run sequentially BEFORE main containers start. Must complete for the pod to start. If one fails, the pod restarts (per policy). Use for DB migrations or waiting for dependencies.',
            yaml: `spec:
  initContainers:
  - name: wait-db
    image: busybox
    command: ['sh', '-c', 'until nc -z db:5432; do sleep 2; done']`
        },
        'pods-sidecar': {
            id: 'pods-sidecar',
            title: 'Sidecar Containers',
            type: 'topic',
            body: 'Native support (1.29+): set restartPolicy: Always on an initContainer. They start before and stay running until main containers finish. Used for logging, proxies, or config-sync.',
            yaml: `spec:
  initContainers:
  - name: log-agent
    image: fluent-bit
    restartPolicy: Always`
        },
        'pods-ephemeral': {
            id: 'pods-ephemeral',
            title: 'Ephemeral Containers',
            type: 'topic',
            body: 'Special debug containers injected into a running pod. They have no ports or resources and cannot be removed. Best for distroless image debugging.',
            yaml: `// Use via CLI:
kubectl debug -it <pod> --image=busybox --target=<container>`
        },
        'pods-lifecycle': {
            id: 'pods-lifecycle',
            title: 'Lifecycle & Hooks',
            type: 'topic',
            body: 'Hooks:\n- postStart: Immediately after container creation (concurrent with ENTRYPOINT)\n- preStop: Blocks SIGTERM until complete. Use for graceful connection draining.',
            yaml: `lifecycle:
  preStop:
    exec:
      command: ["/bin/sh", "-c", "nginx -s quit"]`
        },
        'pods-resources': {
            id: 'pods-resources',
            title: 'Resource Management',
            type: 'topic',
            body: 'Requests: Guaranteed resources (used by scheduler). \nLimits: Hard cap. Memory overflow = OOMKilled. CPU overflow = Throttled.\nQoS Classes: Guaranteed, Burstable, BestEffort.',
            yaml: `resources:
  requests:
    cpu: "250m"
    memory: "64Mi"
  limits:
    cpu: "500m"
    memory: "128Mi"`
        },
        'pods-probes': {
            id: 'pods-probes',
            title: 'Health Checks (Probes)',
            type: 'topic',
            body: '1. Liveness: Is the app deadlocked? (Restarts container on failure).\n2. Readiness: Is it ready for traffic? (Removes from Service endpoints).\n3. Startup: Disables probes during slow app startup.',
            yaml: `livenessProbe:
  httpGet:
    path: /health
    port: 8080`,
            generateLink: 'Pod'
        },
        // --- 07: WORKLOADS ---
        'ch-workloads': {
            id: 'ch-workloads',
            title: '07 — Workload Controllers',
            type: 'chapter',
            body: 'Controllers that manage groups of pods to ensure high availability.',
            children: ['workload-deployment', 'workload-sts', 'workload-ds', 'workload-jobs']
        },
        'workload-deployment': {
            id: 'workload-deployment',
            title: 'Deployments',
            type: 'topic',
            body: 'Manages a ReplicaSet. Handles rolling updates (zero downtime), rollbacks, and scaling. The most common workload type.',
            yaml: `apiVersion: apps/v1
kind: Deployment
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels: { app: web }
  template:
    metadata: { labels: { app: web } }
    spec:
      containers: [{ name: nginx, image: nginx }]`,
            generateLink: 'Deployment'
        },
        'workload-sts': {
            id: 'workload-sts',
            title: 'StatefulSets',
            type: 'topic',
            body: 'For stateful apps (DBs). Features: Stable unique pod names (pod-0, pod-1), stable network IDs (via Headless Service), and individual storage via VolumeClaimTemplates.',
            generateLink: 'StatefulSet'
        },
        'workload-ds': {
            id: 'workload-ds',
            title: 'DaemonSets',
            type: 'topic',
            body: 'Ensures one copy of a pod runs on every (or selected) node. New nodes automatically get the pod. Ideal for logs, monitoring, and network plugins.',
            generateLink: 'DaemonSet'
        },
        'workload-jobs': {
            id: 'workload-jobs',
            title: 'Jobs & CronJobs',
            type: 'topic',
            body: 'Jobs: Run until a set number of successes (migrations). CronJobs: Run Jobs on a schedule. History limits keep track of past runs.',
            generateLink: 'CronJob'
        },
        // --- 08: NETWORKING ---
        'ch-services': {
            id: 'ch-services',
            title: '08 — Services & Networking',
            type: 'chapter',
            body: 'Stable discovery and load balancing for dynamic pod IPs.',
            children: ['svc-types', 'svc-dns']
        },
        'svc-types': {
            id: 'svc-types',
            title: 'Service Types',
            type: 'topic',
            body: '1. ClusterIP: Internal IP only.\n2. NodePort: Exposes on node IP at port 30000-32767.\n3. LoadBalancer: Integrates with cloud (AWS ELB/GCP LB).\n4. ExternalName: Returns a CNAME record.',
            yaml: `apiVersion: v1
kind: Service
spec:
  type: ClusterIP
  selector: { app: web }
  ports: [{ port: 80, targetPort: 8080 }]`,
            generateLink: 'Service'
        },
        'svc-dns': {
            id: 'svc-dns',
            title: 'Networking & DNS',
            type: 'topic',
            body: 'Pods resolve services by full FQDN: <svc>.<ns>.svc.cluster.local. CoreDNS handles resolution. Headless services (clusterIP: None) return pod IPs directly.'
        },
        // --- 09: INGRESS ---
        'ch-ingress': {
            id: 'ch-ingress',
            title: '09 — Ingress',
            type: 'chapter',
            body: 'External HTTP/HTTPS routing layer with TLS termination.',
            children: ['ing-details']
        },
        'ing-details': {
            id: 'ing-details',
            title: 'Ingress Routing',
            type: 'topic',
            body: 'Requires an Ingress Controller. Supports host-based (api.example.com) and path-based (/api/v1) routing. TLS secrets store certificates.',
            generateLink: 'Ingress'
        },
        // --- 10: NETWORK POLICY ---
        'ch-np': {
            id: 'ch-np',
            title: '10 — Network Policies',
            type: 'chapter',
            body: 'The firewall of Kubernetes clusters.',
            children: ['np-logic']
        },
        'np-logic': {
            id: 'np-logic',
            title: 'L3/L4 Isolation',
            type: 'topic',
            body: 'By default, K8s allows all communication. NetworkPolicies provide isolation. If a pod is targeted, all non-explicitly allowed traffic is dropped.',
            generateLink: 'NetworkPolicy'
        },
        // --- 11: STORAGE ---
        'ch-storage': {
            id: 'ch-storage',
            title: '11 — Storage (PV & PVC)',
            type: 'chapter',
            body: 'Managing persistent data across pod restarts.',
            children: ['storage-basics', 'storage-sc']
        },
        'storage-basics': {
            id: 'storage-basics',
            title: 'PV, PVC & Access Modes',
            type: 'topic',
            body: 'PersistentVolume (PV): The actual disk. PersistentVolumeClaim (PVC): The request for a disk. Modes: RWO (one node read/write), ROX (many read), RWX (many read/write).',
            generateLink: 'PersistentVolumeClaim'
        },
        'storage-sc': {
            id: 'storage-sc',
            title: 'Storage Classes',
            type: 'topic',
            body: 'Enables dynamic provisioning. The cluster auto-creates PVs when a PVC is submitted. Reclaim policies: Delete (default) or Retain.',
            generateLink: 'StorageClass'
        },
        // --- 12: CONFIG & SECRETS ---
        'ch-config': {
            id: 'ch-config',
            title: '12 — Config & Secrets',
            type: 'chapter',
            body: 'Decoupling application code from environment settings.',
            children: ['cfg-cm', 'cfg-sec']
        },
        'cfg-cm': {
            id: 'cfg-cm',
            title: 'ConfigMaps',
            type: 'topic',
            body: 'Stores non-sensitive config (properties, yaml). Consumable as env vars or mounted files. 1MiB limit per object.',
            generateLink: 'ConfigMap'
        },
        'cfg-sec': {
            id: 'cfg-sec',
            title: 'Secrets',
            type: 'topic',
            body: 'Stores sensitive data (keys, certs). Base64 encoded by default. Stored in memory (tmpfs) on worker nodes. Use RBAC to protect!',
            generateLink: 'Secret'
        },
        // --- 13: RESOURCE MANAGEMENT (MISSING PREVIOUSLY) ---
        'ch-res-mgmt': {
            id: 'ch-res-mgmt',
            title: '13 — Namespace Resource Management',
            type: 'chapter',
            body: 'Capping and defaulting resource usage at the namespace level.',
            children: ['res-quota', 'res-limitrange']
        },
        'res-quota': {
            id: 'res-quota',
            title: 'ResourceQuotas',
            type: 'topic',
            body: 'Limits the total resource consumption in a namespace (e.g., max 4 CPUs total). Prevents one team from hogging the cluster.',
            yaml: `apiVersion: v1
kind: ResourceQuota
spec:
  hard:
    requests.cpu: "4"
    requests.memory: 8Gi
    pods: "10"`,
            generateLink: 'ResourceQuota'
        },
        'res-limitrange': {
            id: 'res-limitrange',
            title: 'LimitRanges',
            type: 'topic',
            body: 'Sets default, min, and max resource requests/limits for individual containers in a namespace.',
            yaml: `apiVersion: v1
kind: LimitRange
spec:
  limits:
  - type: Container
    default: { cpu: 500m, memory: 512Mi }
    defaultRequest: { cpu: 100m, memory: 256Mi }`,
            generateLink: 'LimitRange'
        },
        // --- 14: SECURITY & RBAC ---
        'ch-security': {
            id: 'ch-security',
            title: '14 — Security (RBAC/SA)',
            type: 'chapter',
            body: 'Authentication, Authorization, and hardened environments.',
            children: ['sec-rbac', 'sec-sa', 'sec-ctx']
        },
        'sec-rbac': {
            id: 'sec-rbac',
            title: 'RBAC (Role-Based Access)',
            type: 'topic',
            body: 'Role/ClusterRole: Defines permissions (get, watch, etc.). RoleBinding/ClusterRoleBinding: Binds permissions to subjects (Users, Groups, SAs).',
            generateLink: 'Role'
        },
        'sec-sa': {
            id: 'sec-sa',
            title: 'Service Accounts',
            type: 'topic',
            body: 'Identities for pods. automated tokens are mounted for API access. Best practice: opt-out if not needed.',
            generateLink: 'ServiceAccount'
        },
        'sec-ctx': {
            id: 'sec-ctx',
            title: 'Security Context',
            type: 'topic',
            body: 'Pod/Container level configuration for harding: runAsNonRoot: true, readOnlyRootFilesystem: true, drop capabilities.',
            yaml: `securityContext:
  runAsUser: 1000
  runAsNonRoot: true
  readOnlyRootFilesystem: true`
        },
        // --- 15: SCHEDULING ---
        'ch-scheduling': {
            id: 'ch-scheduling',
            title: '15 — Scheduling & Placement',
            type: 'chapter',
            body: 'Fine-grained control over where pods land.',
            children: ['sched-t-t', 'sched-aff', 'sched-spread']
        },
        'sched-t-t': {
            id: 'sched-t-t',
            title: 'Taints & Tolerations',
            type: 'topic',
            body: 'Taints (on node): "Do not schedule here unless...". Tolerations (on pod): "I can handle this taint". Used for dedicated hardware.'
        },
        'sched-aff': {
            id: 'sched-aff',
            title: 'Affinity & Anti-Affinity',
            type: 'topic',
            body: 'Node Affinity (Hard/Soft): Place pod on specific hardware. Pod Anti-Affinity: Spread pod replicas apart across different failure domains.'
        },
        'sched-spread': {
            id: 'sched-spread',
            title: 'Topology Spread',
            type: 'topic',
            body: 'TopologySpreadConstraints: Enforce even balance of pods across multiple zones or racks.',
            yaml: `topologySpreadConstraints:
- maxSkew: 1
  topologyKey: zone
  whenUnsatisfiable: DoNotSchedule`
        },
        // --- 16: AUTOSCALING ---
        'ch-autoscaling': {
            id: 'ch-autoscaling',
            title: '16 — Autoscaling',
            type: 'chapter',
            body: 'Dynamic cluster growth and resilience.',
            children: ['auto-hpa-vpa-pdb']
        },
        'auto-hpa-vpa-pdb': {
            id: 'auto-hpa-vpa-pdb',
            title: 'HPA, VPA & PDB',
            type: 'topic',
            body: 'HPA: Scales replica count. VPA: Adjusts resources. PDB (Pod Disruption Budget): Guarantees availability during maintenance.',
            generateLink: 'HorizontalPodAutoscaler'
        },
        // --- 17: EXTENDING K8S ---
        'ch-extending': {
            id: 'ch-extending',
            title: '17 — Extending Kubernetes',
            type: 'chapter',
            body: 'Custom resources and new API patterns.',
            children: ['ext-crd', 'ext-gw']
        },
        'ext-crd': {
            id: 'ext-crd',
            title: 'CRDs & Operators',
            type: 'topic',
            body: 'CustomResourceDefinitions extend the API. Operators are controllers that manage these CRDs to automate complex apps.',
            generateLink: 'CustomResourceDefinition'
        },
        'ext-gw': {
            id: 'ext-gw',
            title: 'Gateway API',
            type: 'topic',
            body: 'The future of K8s networking. Expressive, role-oriented, and solves many Ingress limitations.',
            generateLink: 'Gateway'
        },
        // --- 18: DEBUGGING ---
        'ch-debugging': {
            id: 'ch-debugging',
            title: '18 — Troubleshooting Guide',
            type: 'chapter',
            body: 'How to fix what breaks.',
            children: ['debug-states', 'debug-network']
        },
        'debug-states': {
            id: 'debug-states',
            title: 'Investigative Loop',
            type: 'topic',
            body: '1. describe: Find events. \n2. logs [--previous]: See app errors. \n3. exec: Test from inside. \nStuck in Pending? Check resources/taints. CrashLoop? Check logs.'
        },
        'debug-network': {
            id: 'debug-network',
            title: 'Service Debug',
            type: 'topic',
            body: 'Empty Endpoints? Label selector mismatch. Not reachable? Check kube-proxy and NetworkPolicies.'
        },
        // --- 19: PRODUCTION (FINAL CHAPTER) ---
        'ch-production': {
            id: 'ch-production',
            title: '19 — Production Checklist',
            type: 'chapter',
            body: 'The gold standard for stable deployments.',
            children: ['prod-patterns']
        },
        'prod-patterns': {
            id: 'prod-patterns',
            title: 'The Production Manifesto',
            type: 'topic',
            body: '- Replicas: min 2-3.\n- Requests/Limits: Essential for stability.\n- Probes: Required for HA.\n- Image tags: NO :latest.\n- RBAC: Least privilege.\n- Pod Security: Restricted mode.\n- NetworkPolicies: Default deny.'
        }
    }
};
//# sourceMappingURL=curriculum.js.map