# k8s-wizard — Complete Project Description
### Interactive CLI to Generate Kubernetes YAML Files + Learn Kubernetes From Scratch

---

## 1. Overview

`k8s-wizard` is an open-source, globally installable CLI tool with two deeply connected purposes:

1. **Generate** — walks users through a fully interactive, prompt-driven flow to produce valid Kubernetes YAML files covering every resource type and every field defined in the official Kubernetes OpenAPI specification.
2. **Learn** — an in-terminal Kubernetes curriculum covering every concept from "what is a container?" to advanced production topics like Gang Scheduling, Dynamic Resource Allocation, and API Priority & Fairness — with expandable sections, real YAML examples, and a direct bridge from any topic into the generator.

The tool is designed so that a complete beginner with zero Kubernetes knowledge can install it, work through the learning path, and generate production-grade YAML files — entirely without leaving the terminal.

---

## 2. Installation & Commands

```bash
npm install -g k8s-wizard        # install once globally

k8s-wizard learn                 # interactive Kubernetes learning curriculum
k8s-wizard generate              # generate any Kubernetes YAML file
k8s-wizard learn --topic pods    # jump directly to a specific topic
k8s-wizard generate --resource Deployment  # skip resource selection
```

---

## 3. The `learn` Command — Full Curriculum

### UI Design: Split-Pane Tree Navigator

The `learn` command renders a **split-pane terminal UI** — a folder-tree on the left, live documentation on the right. Users navigate with arrow keys; no menus, no prompts, no clutter.

```
┌─────────────────────────────────────────────────────────────────────────┐
│  ●  ●  ●   k8s-wizard — learn                                           │
├──────────────────────────────┬──────────────────────────────────────────┤
│  ▸ 00 — pre-kubernetes       │  Deployment                              │
│  ▸ 01 — architecture         │  ─────────────────────────────────────   │
│  ▸ 02 — kubectl & setup      │  workload controller                     │
│  ▾ 03 — pods            ←selected                                       │
│      · pod fundamentals      │  The most-used workload resource.        │
│      · pod lifecycle         │  Manages a ReplicaSet, which manages     │
│      · probes                │  Pods. Handles rolling updates and       │
│      · init & sidecar        │  rollbacks automatically.                │
│      · resource limits       │                                          │
│  ▾ 04 — workload controllers │  Key fields: replicas, selector,         │
│    ▸ deployment         ←doc │  template (the Pod spec), strategy       │
│      · statefulset           │                                          │
│      · daemonset             │  Rolling update strategy ensures zero    │
│      · job & cronjob         │  downtime: starts new Pods before        │
│  ▸ 05 — networking           │  stopping old ones. Control the pace     │
│  ▸ 06 — storage              │  with maxSurge and maxUnavailable.       │
│  ▸ 07 — config & secrets     │                                          │
│  ▸ 08 — rbac & security      │  Roll back:                              │
│  ▸ 09 — scheduling           │  kubectl rollout undo deployment/my-app  │
│  ▸ 10 — autoscaling          │                                          │
│  ▸ 11 — extending k8s        │  ─────────────────────────────────────   │
│  ▸ 12 — production patterns  │  ↑ ↓ navigate · enter open · esc back    │
├──────────────────────────────┴──────────────────────────────────────────┤
│  /deployment                                               142 topics   │
└─────────────────────────────────────────────────────────────────────────┘
```

### Keyboard Controls

| Key | Action |
|-----|--------|
| `↑` `↓` | Move through tree items |
| `→` | Expand a chapter or section |
| `←` | Collapse, or jump to parent |
| `Enter` | Toggle open/close + show doc on right |
| `Esc` | Clear the doc pane |

### Visual Language (Terminal Colors via `chalk`)

| Element | Style |
|---------|-------|
| Chapter headers (`00 — pre-kubernetes`) | `chalk.blue.bold` |
| Section names | `chalk.white` |
| Topic leaves | `chalk.gray` |
| `▸` / `▾` expand icons | `chalk.dim` |
| Selected row | `chalk.bgBlue.white` (highlighted) |
| Doc pane title | `chalk.white.bold` |
| Doc pane body | `chalk.gray` |
| Inline `code` snippets | `chalk.cyan` |
| Status bar path | `chalk.dim` |

### Layout Implementation

The split-pane UI is built using Node.js `readline` with raw mode and `process.stdout.write` for direct cursor control — no heavy TUI library needed. The left pane is 32 characters wide; the right pane fills the remaining terminal width. Both panes scroll independently.

```
Left pane (32 cols)          Right pane (terminal width - 34 cols)
────────────────────────     ────────────────────────────────────────
Tree navigator               Live doc content
Arrow key navigation         Rendered on topic selection
chalk.blue chapters          chalk syntax-highlighted YAML examples
chalk.gray topics            Scrollable with ↑ ↓ when focused
```

### Doc Pane Content Per Topic

Every topic's doc entry contains:

```typescript
type TopicDoc = {
  title: string          // shown large at top of right pane
  type: string           // 'chapter' | 'section' | 'topic'
  body: string           // explanation paragraphs (plain text)
  yaml?: string          // optional YAML example (syntax highlighted)
  seeAlso?: string[]     // related topic IDs to suggest
  generateLink?: string  // resource name to pre-scope `k8s-wizard generate`
}
```

Every topic ends with a `generateLink` that lets users press `g` to launch `k8s-wizard generate` pre-scoped to the relevant resource — connecting learning directly to doing.

### Tree Structure (13 Chapters, 142 Topics)

```
src/learn/content/
├── 00-pre-k8s/              (4 topics)
├── 01-architecture/         (12 topics)
├── 02-kubectl-setup/        (8 topics)
├── 03-pods/                 (10 topics)
├── 04-workloads/            (14 topics)
├── 05-networking/           (16 topics)
├── 06-storage/              (12 topics)
├── 07-config-secrets/       (8 topics)
├── 08-rbac-security/        (14 topics)
├── 09-scheduling/           (12 topics)
├── 10-autoscaling/          (8 topics)
├── 11-extending/            (10 topics)
└── 12-production/           (14 topics)
```

Every topic has expandable sub-sections. Every topic ends with **"Try generating a resource now →"** (`g` key) which launches `k8s-wizard generate` pre-scoped to the relevant resource.

---

### Complete Learning Curriculum (All Topics)

---

#### CHAPTER 0 — Pre-Kubernetes Foundations
> These topics are drawn from the video course and ensure true beginners can follow along.

- The problem with traditional deployment (bare metal era)
- Virtual Machines and hypervisors — solving isolation
- Containers — what they are, why they're lighter than VMs
- What is Docker? Images, containers, Dockerfile basics
- Docker Compose — running multi-container apps locally
- Why Docker alone isn't enough at scale
- What is container orchestration and why we need it
- Kubernetes vs Docker Swarm vs Apache Mesos — comparison table
- The CNCF (Cloud Native Computing Foundation) and the K8s ecosystem

---

#### CHAPTER 1 — Kubernetes Architecture & Core Concepts

**1.1 Cluster Overview**
- What is a Kubernetes cluster?
- Control Plane vs Worker Nodes — roles and responsibilities
- How kubectl communicates with the cluster (API flow)
- Declarative vs imperative configuration — the K8s philosophy

**1.2 Control Plane Components**
- `kube-apiserver` — the front door to the cluster, REST API gateway
- `etcd` — the distributed key-value store, the cluster's brain
- `kube-scheduler` — how Pods get assigned to Nodes
- `kube-controller-manager` — the reconciliation loop engine
- `cloud-controller-manager` — bridging K8s with cloud providers

**1.3 Node Components**
- `kubelet` — the agent on every Node that runs Pods
- `kube-proxy` — network rules and service routing per Node
- Container Runtime (containerd, CRI-O) — what actually runs containers
- Container Runtime Interface (CRI) — how K8s talks to runtimes

**1.4 Kubernetes API & Objects**
- What is a Kubernetes object? (desired state vs actual state)
- `apiVersion`, `kind`, `metadata`, `spec`, `status` — anatomy of every YAML
- Object names and UIDs
- Labels and selectors — tagging and filtering resources
- Annotations — non-identifying metadata
- Namespaces — logical isolation within a cluster
- Field selectors
- Finalizers — blocking deletion until conditions are met
- Owners and dependents (garbage collection chains)
- Recommended labels (app.kubernetes.io/*)
- Storage versions

**1.5 The Kubernetes API**
- API groups (core, apps, batch, networking, rbac, etc.)
- API versioning (v1, v1beta1, v1alpha1)
- How to use the API directly with curl
- API access control overview

---

#### CHAPTER 2 — Cluster Setup & kubectl

**2.1 Local Development**
- What is Minikube? Why use it?
- Installing Minikube (macOS, Linux, Windows)
- Starting, stopping, and deleting a Minikube cluster
- Minikube dashboard — the web UI
- What is kind (Kubernetes in Docker)?
- Setting up a 3-node cluster with kubeadm (Ubuntu/VirtualBox)

**2.2 kubectl — The Kubernetes CLI**
- Installing and configuring kubectl
- kubeconfig files — how kubectl knows which cluster to talk to
- Contexts — switching between clusters and namespaces
- Essential kubectl commands (full reference):
  - `kubectl get` — list resources
  - `kubectl describe` — detailed resource info
  - `kubectl apply` — create/update from YAML
  - `kubectl create` — imperative creation
  - `kubectl delete` — remove resources
  - `kubectl logs` — view container logs
  - `kubectl exec` — run commands inside a container
  - `kubectl port-forward` — forward a local port to a Pod
  - `kubectl rollout` — manage Deployment rollouts
  - `kubectl scale` — change replica count
  - `kubectl set` — update resource fields
  - `kubectl label` — add/remove labels
  - `kubectl annotate` — add/remove annotations
  - `kubectl top` — view resource usage
  - `kubectl cordon` / `kubectl drain` / `kubectl uncordon` — Node management
  - `kubectl taint` — taint a Node
  - `kubectl diff` — preview changes before applying
  - `kubectl explain` — in-terminal field documentation
  - `kubectl api-resources` — list all resource types
  - `kubectl api-versions` — list all API versions
  - `kubectl config` — manage kubeconfig
- Bash/Zsh completion for kubectl
- `kubectl` output formats: `-o yaml`, `-o json`, `-o wide`, `-o jsonpath`, `-o custom-columns`

---

#### CHAPTER 3 — YAML Deep Dive

- What is YAML? Syntax rules, gotchas
- YAML vs JSON for Kubernetes
- Multi-document YAML files (`---` separator)
- Anatomy of every Kubernetes YAML:
  - `apiVersion` — which API group and version
  - `kind` — the resource type
  - `metadata` — name, namespace, labels, annotations
  - `spec` — the desired state
  - `status` — the actual state (set by K8s, never you)
- Writing your first Pod YAML from scratch
- Common YAML mistakes (indentation, types, quotes)
- Using `kubectl explain` to discover valid YAML fields
- Dry-run mode — validate YAML without applying

---

#### CHAPTER 4 — Containers in Kubernetes

- Container images — registries, tags, digests
- Image pull policies (`Always`, `IfNotPresent`, `Never`)
- Private registries and `imagePullSecrets`
- Container environment variables
- Container lifecycle hooks — `postStart` and `preStop`
- Runtime Classes — choosing a container runtime per Pod
- Container Runtime Interface (CRI) — under the hood
- Init containers — run-before-main setup containers
- Sidecar containers — long-running helpers alongside main container
- Ephemeral containers — debug containers attached to running Pods

---

#### CHAPTER 5 — Pods (The Core Unit)

**5.1 Pod Fundamentals**
- What is a Pod? Why is it the smallest deployable unit?
- Single-container vs multi-container Pods
- Pods share network namespace and storage
- Pod YAML — complete field reference

**5.2 Pod Lifecycle**
- Pod phases: `Pending`, `Running`, `Succeeded`, `Failed`, `Unknown`
- Container states: `Waiting`, `Running`, `Terminated`
- Restart policies: `Always`, `OnFailure`, `Never`
- Pod conditions: `PodScheduled`, `ContainersReady`, `Initialized`, `Ready`
- How Pods are created, scheduled, and terminated

**5.3 Pod Configuration**
- Resource requests and limits (CPU, memory)
- Pod Quality of Service (QoS) classes: `Guaranteed`, `Burstable`, `BestEffort`
- Liveness probes — is the container alive?
- Readiness probes — is the container ready to receive traffic?
- Startup probes — for slow-starting containers
- Probe types: `httpGet`, `tcpSocket`, `exec`, `grpc`
- `terminationGracePeriodSeconds`
- Pod hostname and subdomain
- Downward API — exposing Pod metadata to containers
- User namespaces (Linux kernel-level isolation)
- Advanced Pod config: `dnsPolicy`, `hostNetwork`, `hostPID`, `hostIPC`

**5.4 Pod Disruptions**
- Voluntary vs involuntary disruptions
- PodDisruptionBudget — protecting availability during disruptions

---

#### CHAPTER 6 — Workload Controllers

**6.1 ReplicaSet**
- What ReplicaSet does — maintaining a stable set of Pods
- Selector matching
- When to use ReplicaSet directly (rarely — prefer Deployment)

**6.2 Deployment** ⭐
- What a Deployment manages
- Deployment YAML — complete field reference
- Rolling update strategy — `maxSurge`, `maxUnavailable`
- Recreate strategy
- Pausing and resuming rollouts
- `kubectl rollout history` — viewing revision history
- `kubectl rollout undo` — rolling back
- Canary deployments pattern
- Blue-green deployments pattern

**6.3 StatefulSet** ⭐
- Stateful vs stateless applications (explained by example)
- What StatefulSet provides: stable network IDs, stable storage, ordered deployment
- Headless services and StatefulSet DNS
- VolumeClaimTemplates — per-Pod persistent storage
- Ordered Pod creation and deletion
- Pod management policies: `OrderedReady` vs `Parallel`
- Update strategies for StatefulSets
- Use cases: databases (PostgreSQL, MySQL, Cassandra), message queues (Kafka, RabbitMQ)

**6.4 DaemonSet**
- What DaemonSet does — run exactly one Pod per Node
- Update strategies
- Running on specific Nodes with `nodeSelector` / affinity
- Use cases: log collectors (Fluentd), monitoring agents (Prometheus Node Exporter), network plugins (CNI)

**6.5 Job**
- Run-to-completion workloads
- Completions and parallelism
- Handling Pod failures — `backoffLimit`
- Indexed Jobs
- Job patterns: single job, parallel with fixed count, work queue
- TTL for finished Jobs (`ttlSecondsAfterFinished`)

**6.6 CronJob**
- Schedule syntax (cron format)
- `concurrencyPolicy`: `Allow`, `Forbid`, `Replace`
- `startingDeadlineSeconds`
- `successfulJobsHistoryLimit` / `failedJobsHistoryLimit`

**6.7 ReplicationController**
- Legacy predecessor to ReplicaSet (covered for completeness)

---

#### CHAPTER 7 — Services, Networking & Load Balancing

**7.1 How Pod Networking Works**
- Every Pod gets a unique cluster-wide IP
- Pods can reach each other directly — the flat network model
- Why Pod IPs are ephemeral and can't be relied on
- Why Services exist

**7.2 Service** ⭐
- What a Service is — a stable virtual IP + DNS name
- Service types:
  - `ClusterIP` — internal cluster access only (default)
  - `NodePort` — expose on a static port on every Node
  - `LoadBalancer` — provision a cloud load balancer
  - `ExternalName` — map to an external DNS name
- Service selectors and label matching
- Ports: `port`, `targetPort`, `nodePort`, `protocol`
- Headless Services (`clusterIP: None`) — direct Pod DNS resolution
- Service without selectors — manually define endpoints
- Multi-port Services
- Session affinity (`ClientIP`)
- `externalTrafficPolicy`: `Cluster` vs `Local`
- Service topology and traffic routing

**7.3 Ingress** ⭐
- What Ingress does — HTTP/HTTPS routing into the cluster
- Ingress vs Service LoadBalancer — when to use each
- Ingress rules: host-based and path-based routing
- TLS termination with Ingress
- `pathType`: `Exact`, `Prefix`, `ImplementationSpecific`
- Ingress annotations (nginx-specific, traefik-specific)
- Multiple Ingress resources and rule merging

**7.4 Ingress Controllers**
- What an Ingress Controller is (Ingress alone does nothing)
- Popular controllers: NGINX, Traefik, HAProxy, AWS ALB, GCE
- `IngressClass` — selecting which controller handles an Ingress

**7.5 Gateway API**
- The next generation of Ingress (replacing Ingress in the future)
- Gateway, GatewayClass, HTTPRoute, TCPRoute, GRPCRoute
- Why Gateway API is more expressive than Ingress

**7.6 EndpointSlices**
- What EndpointSlices replaced (Endpoints)
- How Services track Pod IPs under the hood

**7.7 Network Policies** ⭐
- Default behaviour: all Pods can talk to all Pods
- What NetworkPolicy does — firewall rules between Pods
- Ingress and egress policy rules
- Selectors: `podSelector`, `namespaceSelector`, `ipBlock`
- Default deny-all pattern (most secure baseline)
- Allowing specific traffic patterns
- Network Policy providers: Calico, Cilium, Antrea, Weave, kube-router
- Common patterns: isolating namespaces, allowing only frontend → backend

**7.8 DNS in Kubernetes**
- CoreDNS — the cluster DNS server
- DNS resolution for Services: `my-svc.my-namespace.svc.cluster.local`
- DNS resolution for Pods
- Custom DNS configuration in Pods
- `ndots` and search domains

**7.9 Advanced Networking**
- IPv4/IPv6 dual-stack clusters
- Topology-aware routing — routing traffic to nearby endpoints
- Service ClusterIP allocation
- Service internal traffic policy
- Networking on Windows nodes

---

#### CHAPTER 8 — Storage

**8.1 Volumes**
- Why containers need external storage (ephemeral filesystem problem)
- Volume types and when to use each:
  - `emptyDir` — temporary Pod-scoped storage
  - `hostPath` — mount a Node directory (use with caution)
  - `configMap` — mount ConfigMap as files
  - `secret` — mount Secrets as files
  - `projected` — combine multiple sources into one mount
  - `nfs` — Network File System mount
  - `iscsi`, `fc` — SAN storage
  - `csi` — Container Storage Interface (modern standard)
  - `downwardAPI` — expose Pod metadata as files

**8.2 Persistent Volumes (PV) & Persistent Volume Claims (PVC)** ⭐
- The problem: Pods are ephemeral, data must survive them
- PersistentVolume — a piece of storage in the cluster
- PersistentVolumeClaim — a request for storage by a Pod
- Static provisioning — admin creates PVs manually
- Dynamic provisioning — StorageClass auto-creates PVs on demand
- Access modes: `ReadWriteOnce`, `ReadOnlyMany`, `ReadWriteMany`, `ReadWriteOncePod`
- Reclaim policies: `Retain`, `Recycle`, `Delete`
- Volume binding modes: `Immediate` vs `WaitForFirstConsumer`
- PVC lifecycle: Pending → Bound → Released
- Expanding PVCs (resizing volumes)

**8.3 StorageClass**
- What StorageClass does — defining storage profiles
- Provisioners (AWS EBS, GCE PD, Azure Disk, NFS, local)
- Parameters — provisioner-specific config
- `reclaimPolicy`, `volumeBindingMode`, `allowVolumeExpansion`
- Setting a default StorageClass

**8.4 Advanced Storage**
- Projected volumes — combining secret + configmap + serviceAccountToken + downwardAPI
- Ephemeral volumes — short-lived inline volumes (`generic`, `emptyDir`, `CSI`)
- Volume snapshots — point-in-time copies of PVCs
- Volume snapshot classes
- CSI volume cloning — duplicate a PVC
- Storage capacity tracking
- Node-specific volume limits
- Local ephemeral storage limits
- Volume health monitoring
- VolumeAttachment — tracking CSI volume attachment to Nodes

---

#### CHAPTER 9 — Configuration

**9.1 ConfigMap** ⭐
- What ConfigMap is — externalising non-sensitive config
- Creating from literals, files, directories
- Consuming as environment variables (`env`, `envFrom`)
- Consuming as volume-mounted files
- Immutable ConfigMaps
- Hot-reloading config (mounted volumes update automatically)

**9.2 Secrets** ⭐
- What Secrets are — sensitive data (passwords, tokens, keys)
- Secret types: `Opaque`, `kubernetes.io/tls`, `kubernetes.io/dockerconfigjson`, `kubernetes.io/service-account-token`, `kubernetes.io/ssh-auth`, `kubernetes.io/basic-auth`, `bootstrap.kubernetes.io/token`
- Base64 encoding (NOT encryption — it's encoding)
- Consuming as environment variables
- Consuming as volume-mounted files
- `stringData` vs `data`
- Immutable Secrets
- Good practices for Secrets (encryption at rest, RBAC, audit)
- Encrypting Secrets at rest with KMS providers

**9.3 Resource Management** ⭐
- CPU units: cores and millicores (e.g. `500m` = 0.5 CPU)
- Memory units: bytes, Ki, Mi, Gi
- Requests — guaranteed minimum
- Limits — maximum allowed
- What happens when limits are exceeded (OOM killed, CPU throttled)
- QoS classes revisited: Guaranteed / Burstable / BestEffort
- LimitRange — set default and max per Pod in a namespace
- ResourceQuota — limit total resource usage per namespace

---

#### CHAPTER 10 — Scheduling, Preemption & Eviction

**10.1 How the Scheduler Works**
- The two phases: filtering (feasible Nodes) and scoring (best Node)
- Default scheduler priorities
- Scheduling framework — extension points

**10.2 Assigning Pods to Nodes**
- `nodeSelector` — simple label-based Node selection
- Node Affinity — `requiredDuringSchedulingIgnoredDuringExecution` vs `preferredDuringSchedulingIgnoredDuringExecution`
- Pod Affinity — schedule Pods near other Pods
- Pod Anti-Affinity — keep Pods away from each other

**10.3 Taints and Tolerations** ⭐
- What a taint does — repels Pods from a Node
- Taint effects: `NoSchedule`, `PreferNoSchedule`, `NoExecute`
- Tolerations — allow a Pod to be scheduled on a tainted Node
- `NoExecute` — evicting already-running Pods
- Use cases: dedicated Nodes, Node isolation, GPU Nodes

**10.4 Topology Spread Constraints**
- What topology spread constraints do
- `maxSkew`, `topologyKey`, `whenUnsatisfiable`
- Spreading Pods across zones, racks, Nodes

**10.5 Pod Priority & Preemption**
- PriorityClass — assigning priority scores to Pods
- How low-priority Pods are evicted to make room for high-priority Pods
- `preemptionPolicy`

**10.6 Pod Overhead**
- Extra resource cost of the Pod sandbox (kata containers etc.)

**10.7 Pod Scheduling Readiness**
- Scheduling gates — holding a Pod in "not yet ready to schedule" state

**10.8 Eviction**
- Node-pressure eviction — kubelet evicts Pods when Node is under memory/disk pressure
- API-initiated eviction — graceful eviction via the Eviction API
- Eviction signals and thresholds

**10.9 Advanced Scheduling**
- Dynamic Resource Allocation (DRA) — requesting custom hardware (GPUs, FPGAs)
- Gang Scheduling — schedule a group of Pods all-or-nothing
- Resource Bin Packing — pack Pods densely to reduce fragmentation
- Scheduler Performance Tuning

---

#### CHAPTER 11 — Security

**11.1 Authentication & Authorization Overview**
- The 3 gates: Authentication → Authorization → Admission Control
- Authentication strategies: certificates, bearer tokens, OIDC, webhook
- Authorization modes: RBAC, ABAC, Node, Webhook

**11.2 RBAC — Role-Based Access Control** ⭐
- Why RBAC exists — least privilege for users and workloads
- `Role` — namespaced permissions
- `ClusterRole` — cluster-wide permissions
- `RoleBinding` — assign a Role to a user/group/serviceaccount in a namespace
- `ClusterRoleBinding` — assign a ClusterRole cluster-wide
- Subjects: `User`, `Group`, `ServiceAccount`
- Rules: `apiGroups`, `resources`, `verbs`
- Common verbs: `get`, `list`, `watch`, `create`, `update`, `patch`, `delete`
- Aggregated ClusterRoles
- RBAC good practices (audit, least privilege, avoid ClusterAdmin)
- Common patterns: read-only access, CI/CD service accounts, namespace admin

**11.3 Service Accounts** ⭐
- What a ServiceAccount is — identity for Pods
- Default ServiceAccount
- Creating and assigning custom ServiceAccounts
- Token auto-mounting — `automountServiceAccountToken`
- Projected service account tokens (short-lived, audience-bound)
- Workload identity patterns

**11.4 Pod Security**
- Pod Security Standards: `Privileged`, `Baseline`, `Restricted`
- Pod Security Admission — enforcing standards at namespace level
- SecurityContext at Pod level and container level:
  - `runAsUser`, `runAsGroup`, `runAsNonRoot`
  - `fsGroup`, `supplementalGroups`
  - `readOnlyRootFilesystem`
  - `allowPrivilegeEscalation`
  - `capabilities` (add/drop Linux capabilities)
  - `seccompProfile` — syscall filtering
  - `appArmorProfile`
  - `seLinuxOptions`
- Linux kernel security constraints: seccomp, AppArmor, SELinux, namespaces, cgroups

**11.5 Network Security**
- NetworkPolicy (see Chapter 7.7)
- Controlling API server access
- Kubernetes API server bypass risks
- Multi-tenancy patterns and isolation

**11.6 Secrets Security**
- Encrypting Secrets at rest
- Using KMS providers (AWS KMS, GCP KMS, Azure Key Vault)
- Avoiding Secrets in environment variables (prefer volume mounts)
- Third-party Secrets stores (Vault, External Secrets Operator)

**11.7 Cluster Hardening**
- Hardening authentication mechanisms
- Hardening Scheduler configuration
- Security checklist (official K8s checklist)
- Application security checklist
- Cloud native security (4C model: Cloud, Cluster, Container, Code)
- Securing etcd
- Audit logging

---

#### CHAPTER 12 — Autoscaling

**12.1 Horizontal Pod Autoscaler (HPA)** ⭐
- What HPA does — scale Pods in/out based on metrics
- CPU-based autoscaling (the default)
- Memory-based autoscaling
- Custom metrics autoscaling (Prometheus, Datadog)
- External metrics autoscaling
- `minReplicas`, `maxReplicas`, `targetCPUUtilizationPercentage`
- Stabilization window — preventing flapping
- HPA v2 behaviour policies

**12.2 Vertical Pod Autoscaler (VPA)**
- What VPA does — right-size resource requests automatically
- Update modes: `Off`, `Initial`, `Recreate`, `Auto`
- VPA recommendations — reading them
- VPA vs HPA — when to use which

**12.3 Cluster Autoscaler**
- Scale the number of Nodes up/down based on pending Pods and utilisation
- Works with cloud providers (AWS, GCP, Azure)
- Node group configuration

**12.4 KEDA (Kubernetes Event-Driven Autoscaling)**
- Scale to zero based on event sources (Kafka, SQS, Redis, etc.)
- ScaledObject and ScaledJob

---

#### CHAPTER 13 — Policies

- **LimitRange** — default and max resource limits per Pod/Container/PVC in a namespace
- **ResourceQuota** — total resource caps per namespace (CPU, memory, object count)
- **Process ID Limits** — capping PIDs per Pod and per Node
- **Node Resource Managers** — CPU Manager, Memory Manager, Topology Manager, Device Manager

---

#### CHAPTER 14 — Cluster Administration

**14.1 Namespaces** ⭐
- What namespaces do — virtual clusters within a cluster
- Default namespaces: `default`, `kube-system`, `kube-public`, `kube-node-lease`
- Creating and managing namespaces
- ResourceQuota and LimitRange per namespace
- Cross-namespace access patterns
- When NOT to use namespaces

**14.2 Node Management**
- Node registration and status
- Node conditions: `Ready`, `MemoryPressure`, `DiskPressure`, `PIDPressure`
- Cordoning a Node — prevent new Pods from scheduling
- Draining a Node — evict all Pods safely
- Node autoscaling
- Node shutdown (graceful and non-graceful)
- Swap memory management on Nodes

**14.3 Cluster Networking Administration**
- CNI plugins overview (Calico, Flannel, Cilium, Weave)
- Installing a Network Policy provider
- CoreDNS configuration and customisation
- NodeLocal DNSCache
- IP Masquerade Agent
- Topology-aware routing

**14.4 Certificates & PKI**
- How Kubernetes uses TLS everywhere
- Certificate rotation
- `kubeadm` certificate management
- Generating certificates manually
- PKI best practices

**14.5 etcd Administration**
- etcd backup and restore
- etcd cluster health
- etcd upgrade

**14.6 Observability**
- Logging architecture — how logs flow in K8s
- Log levels and structured logging
- System logs (journald, klog)
- Metrics for K8s system components
- Metrics for K8s object states (kube-state-metrics)
- Distributed tracing for K8s components
- Prometheus + Grafana integration overview
- `kubectl top` — resource usage from metrics-server

**14.7 API Priority & Fairness**
- `FlowSchema` and `PriorityLevelConfiguration`
- Preventing one client from starving others

**14.8 Addons**
- DNS (CoreDNS)
- Dashboard (Kubernetes Web UI)
- Metrics Server
- Network plugins (CNI)
- Storage plugins (CSI)

**14.9 Cluster Upgrades**
- Kubernetes release cycle and versioning
- Upgrading with kubeadm (control plane + worker nodes)
- Version skew policy
- Feature gates — enabling/disabling alpha and beta features

---

#### CHAPTER 15 — Extending Kubernetes

**15.1 Custom Resource Definitions (CRD)**
- What CRDs are — extending the K8s API with custom types
- CRD YAML — schema, validation, versioning
- Listing and watching custom resources with kubectl
- CRD vs ConfigMap for storing config (when to use CRDs)

**15.2 Operators**
- What the Operator pattern is
- Controllers + CRDs = Operator
- Popular operators: cert-manager, Prometheus Operator, Strimzi (Kafka)
- When to write your own Operator

**15.3 Admission Webhooks**
- Mutating admission webhooks — modify objects before storage
- Validating admission webhooks — reject invalid objects
- Webhook best practices

**15.4 API Aggregation Layer**
- Adding custom API servers to extend the K8s API

**15.5 Compute, Storage & Network Extensions**
- Device plugins — expose custom hardware (GPUs, FPGAs, NICs)
- Network plugins (CNI) — how networking is pluggable
- CSI (Container Storage Interface) — how storage is pluggable

---

#### CHAPTER 16 — Production Patterns & Real-World Scenarios

- Deploying a stateless web app end-to-end (Deployment + Service + Ingress)
- Deploying a stateful database (StatefulSet + PVC + Headless Service)
- Secrets management in production (KMS encryption + External Secrets)
- CI/CD pipeline service accounts (least-privilege RBAC)
- Blue-green deployment pattern
- Canary deployment pattern
- Multi-tenant cluster design (Namespaces + RBAC + NetworkPolicy + Quotas)
- Running a microservices app — how all pieces connect
- Debugging common failures:
  - Pod stuck in `Pending` — scheduling issues
  - Pod in `CrashLoopBackOff` — app crashing on start
  - Pod in `ImagePullBackOff` — can't pull image
  - Service not reachable — selector mismatch or DNS issue
  - PVC stuck in `Pending` — no matching PV or StorageClass
  - OOMKilled — memory limit too low

---

## 4. The `generate` Command — Full Resource Coverage

### How It Works

```bash
k8s-wizard generate
```

The generator is **schema-driven** — it reads the official Kubernetes OpenAPI `swagger.json` and generates prompts dynamically for every field. It never hardcodes fields for any resource. This means:

- Every field, type, description, and valid value comes from the real spec
- New Kubernetes versions are supported by updating the schema file
- No field is ever missed

### The Prompt Flow

```
? What resource type do you want to create?
  (inline 💡 hint shown for every resource — expandable)

→ Walk through Basic fields (always shown)
→ "Configure advanced options?" Y/N
  → Yes: walk through Advanced fields (each with expandable 💡 hints)

→ Show syntax-highlighted YAML preview
→ Confirm save → write to .yaml file
```

### Every Resource Supported (by Category)

**Workloads**
| Resource | API Group |
|----------|-----------|
| Pod | core/v1 |
| Deployment | apps/v1 |
| ReplicaSet | apps/v1 |
| StatefulSet | apps/v1 |
| DaemonSet | apps/v1 |
| Job | batch/v1 |
| CronJob | batch/v1 |
| ReplicationController | core/v1 |

**Services & Networking**
| Resource | API Group |
|----------|-----------|
| Service | core/v1 |
| Ingress | networking.k8s.io/v1 |
| IngressClass | networking.k8s.io/v1 |
| NetworkPolicy | networking.k8s.io/v1 |
| EndpointSlice | discovery.k8s.io/v1 |

**Config & Storage**
| Resource | API Group |
|----------|-----------|
| ConfigMap | core/v1 |
| Secret | core/v1 |
| PersistentVolume | core/v1 |
| PersistentVolumeClaim | core/v1 |
| StorageClass | storage.k8s.io/v1 |
| VolumeAttachment | storage.k8s.io/v1 |

**RBAC**
| Resource | API Group |
|----------|-----------|
| ServiceAccount | core/v1 |
| Role | rbac.authorization.k8s.io/v1 |
| ClusterRole | rbac.authorization.k8s.io/v1 |
| RoleBinding | rbac.authorization.k8s.io/v1 |
| ClusterRoleBinding | rbac.authorization.k8s.io/v1 |

**Autoscaling & Availability**
| Resource | API Group |
|----------|-----------|
| HorizontalPodAutoscaler | autoscaling/v2 |
| PodDisruptionBudget | policy/v1 |

**Scheduling & Priority**
| Resource | API Group |
|----------|-----------|
| PriorityClass | scheduling.k8s.io/v1 |
| ResourceQuota | core/v1 |
| LimitRange | core/v1 |

**Cluster**
| Resource | API Group |
|----------|-----------|
| Namespace | core/v1 |
| Node | core/v1 |

**Extensibility**
| Resource | API Group |
|----------|-----------|
| CustomResourceDefinition | apiextensions.k8s.io/v1 |
| APIService | apiregistration.k8s.io/v1 |

**Gateway API**
| Resource | API Group |
|----------|-----------|
| GatewayClass | gateway.networking.k8s.io/v1 |
| Gateway | gateway.networking.k8s.io/v1 |
| HTTPRoute | gateway.networking.k8s.io/v1 |

### Advanced Field Coverage per Resource

Every resource exposes its full field tree. For Deployment this includes:

**Basic:**
`name`, `namespace`, `labels`, `annotations`, `replicas`, `selector`, `image`, `containerName`, `ports`

**Advanced:**
`strategy` (type, rollingUpdate), `minReadySeconds`, `progressDeadlineSeconds`, `revisionHistoryLimit`,
`containers[].resources` (requests/limits), `containers[].env`, `containers[].envFrom`,
`containers[].volumeMounts`, `containers[].livenessProbe`, `containers[].readinessProbe`,
`containers[].startupProbe`, `containers[].lifecycle`, `containers[].securityContext`,
`containers[].imagePullPolicy`, `initContainers[]`, `volumes[]`, `serviceAccountName`,
`imagePullSecrets`, `nodeSelector`, `nodeName`, `affinity` (node, pod, podAntiAffinity),
`tolerations`, `topologySpreadConstraints`, `priorityClassName`, `dnsPolicy`, `dnsConfig`,
`hostNetwork`, `hostPID`, `hostIPC`, `terminationGracePeriodSeconds`, `securityContext` (pod-level),
`runtimeClassName`, `automountServiceAccountToken`

---

## 5. Basic / Advanced Field Split

| Tier | What's included | When shown |
|------|----------------|------------|
| **Basic** | name, namespace, labels, image, replicas, ports, key selectors | Always |
| **Advanced** | affinity, tolerations, probes, securityContext, resources, volumes, lifecycle, initContainers, serviceAccount, dnsPolicy, topologySpreadConstraints | Only if user answers "Configure advanced options? → Yes" |

---

## 6. Technology Stack

| Purpose | Library |
|---------|---------|
| Language | TypeScript (Node.js) |
| Interactive prompts | `@inquirer/prompts` v3 |
| CLI argument parsing | `commander` |
| YAML generation | `js-yaml` |
| Terminal styling | `chalk` |
| Spinners / loading | `ora` |
| Syntax highlighting | `cli-highlight` |
| Schema validation | `zod` |
| Testing | `vitest` |
| Publishing | `np` or `changesets` |

---

## 7. Project Architecture

```
k8s-wizard/
├── src/
│   ├── index.ts
│   ├── commands/
│   │   ├── generate.ts
│   │   └── learn.ts
│   ├── schema/
│   │   ├── loader.ts           # Load & parse k8s swagger.json
│   │   ├── resolver.ts         # Resolve all $ref chains
│   │   └── classifier.ts       # Tag fields as basic vs advanced
│   ├── prompts/
│   │   ├── engine.ts           # Recursive prompt engine
│   │   ├── resource-select.ts
│   │   └── field-types/
│   │       ├── string.ts
│   │       ├── integer.ts
│   │       ├── boolean.ts
│   │       ├── enum.ts
│   │       ├── array.ts
│   │       └── object.ts
│   ├── learn/
│   │   ├── engine.ts           # Expand/collapse interactive engine
│   │   ├── curriculum.ts       # Full topic tree & ordering
│   │   ├── renderer.ts         # Terminal formatting + YAML highlighting
│   │   └── content/
│   │       ├── 00-pre-k8s/
│   │       │   ├── containers-vms.ts
│   │       │   ├── docker-basics.ts
│   │       │   └── why-orchestration.ts
│   │       ├── 01-architecture/
│   │       │   ├── overview.ts
│   │       │   ├── control-plane.ts
│   │       │   ├── node-components.ts
│   │       │   └── api-objects.ts
│   │       ├── 02-setup-kubectl/
│   │       │   ├── minikube.ts
│   │       │   ├── kubeadm.ts
│   │       │   └── kubectl-commands.ts
│   │       ├── 03-yaml/
│   │       │   └── yaml-deep-dive.ts
│   │       ├── 04-containers/
│   │       ├── 05-pods/
│   │       ├── 06-workloads/
│   │       │   ├── replicaset.ts
│   │       │   ├── deployment.ts
│   │       │   ├── statefulset.ts
│   │       │   ├── daemonset.ts
│   │       │   ├── job.ts
│   │       │   └── cronjob.ts
│   │       ├── 07-networking/
│   │       │   ├── pod-networking.ts
│   │       │   ├── service.ts
│   │       │   ├── ingress.ts
│   │       │   ├── gateway-api.ts
│   │       │   ├── network-policy.ts
│   │       │   └── dns.ts
│   │       ├── 08-storage/
│   │       │   ├── volumes.ts
│   │       │   ├── pv-pvc.ts
│   │       │   └── storage-class.ts
│   │       ├── 09-config/
│   │       │   ├── configmap.ts
│   │       │   ├── secrets.ts
│   │       │   └── resource-management.ts
│   │       ├── 10-scheduling/
│   │       │   ├── node-affinity.ts
│   │       │   ├── taints-tolerations.ts
│   │       │   ├── topology-spread.ts
│   │       │   ├── priority-preemption.ts
│   │       │   ├── dra.ts
│   │       │   └── gang-scheduling.ts
│   │       ├── 11-security/
│   │       │   ├── rbac.ts
│   │       │   ├── service-accounts.ts
│   │       │   ├── pod-security.ts
│   │       │   ├── network-security.ts
│   │       │   └── secrets-security.ts
│   │       ├── 12-autoscaling/
│   │       │   ├── hpa.ts
│   │       │   ├── vpa.ts
│   │       │   └── cluster-autoscaler.ts
│   │       ├── 13-policies/
│   │       ├── 14-cluster-admin/
│   │       │   ├── namespaces.ts
│   │       │   ├── node-management.ts
│   │       │   ├── observability.ts
│   │       │   └── cluster-upgrades.ts
│   │       ├── 15-extending/
│   │       │   ├── crds.ts
│   │       │   ├── operators.ts
│   │       │   └── admission-webhooks.ts
│   │       └── 16-production/
│   │           ├── stateless-app-walkthrough.ts
│   │           ├── stateful-db-walkthrough.ts
│   │           └── debugging-guide.ts
│   ├── hints/
│   │   └── index.ts            # Maps resource + field → hint content
│   ├── builder/
│   │   └── yaml-builder.ts
│   ├── output/
│   │   ├── preview.ts
│   │   └── writer.ts
│   └── utils/
│       ├── validators.ts
│       └── constants.ts
├── scripts/
│   └── fetch-schema.ts
├── schema/
│   └── k8s-swagger.json
├── tests/
├── package.json
├── tsconfig.json
└── README.md
```

---

## 8. Build Milestones

| Milestone | Deliverable |
|-----------|-------------|
| M1 | Schema loader + `$ref` resolver |
| M2 | Core prompt engine (all field types: string, int, bool, enum, array, object) |
| M3 | Basic / Advanced classifier |
| M4 | YAML builder + syntax-highlighted preview + file writer |
| M5 | `generate` command end-to-end for all resources |
| M6 | Learn engine (expand/collapse, navigation, topic tree) |
| M7 | Learn content: Chapters 0–3 (Pre-K8s, Architecture, Setup, YAML) |
| M8 | Learn content: Chapters 4–7 (Containers, Pods, Workloads, Networking) |
| M9 | Learn content: Chapters 8–11 (Storage, Config, Scheduling, Security) |
| M10 | Learn content: Chapters 12–16 (Autoscaling, Policies, Admin, Extending, Production) |
| M11 | Inline hints wired into `generate` for all resources and field groups |
| M12 | "Try generating one now →" bridge from every learn topic to generate |
| M13 | Validators, defaults, error messages, polish |
| M14 | README, docs, npm publish |

---

## 9. Publishing

```bash
npm install -g k8s-wizard
```

```json
{
  "name": "k8s-wizard",
  "version": "0.1.0",
  "bin": { "k8s-wizard": "./dist/index.js" },
  "files": ["dist", "schema"]
}
```

---

## 10. What Makes This Different

| Feature | k8s-wizard | kubectl dry-run | k8syaml.com | kubectl-ai | K8s docs |
|---------|-----------|----------------|-------------|------------|----------|
| Full spec coverage (every field) | ✅ | Partial | Partial | Varies | ✅ (reference) |
| Works in terminal | ✅ | ✅ | ❌ | ✅ | ❌ |
| Interactive guided prompts | ✅ | ❌ | ✅ (web) | ❌ | ❌ |
| Built-in full curriculum | ✅ | ❌ | ❌ | ❌ | ❌ |
| Beginner → advanced learning path | ✅ | ❌ | ❌ | ❌ | Partial |
| Inline hints during generation | ✅ | ❌ | ❌ | ❌ | ❌ |
| Learn → Generate bridge | ✅ | ❌ | ❌ | ❌ | ❌ |
| No cluster connection needed | ✅ | ❌ | ✅ | Varies | ✅ |
| Schema-driven accuracy | ✅ | ✅ | ❌ | ❌ | ✅ |
| Covers pre-K8s (Docker, VMs) | ✅ | ❌ | ❌ | ❌ | ❌ |

---

*Project: k8s-wizard | Language: TypeScript / Node.js | Sources: Kubernetes official docs (kubernetes.io) + complete Kubernetes in Hindi course curriculum | License: MIT (proposed)*
