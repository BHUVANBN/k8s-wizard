# Kubernetes — Complete Notes
# Based on official documentation (kubernetes.io) + practical examples
________________________________________________________________________________________________________________

Kubernetes (K8s) - open-source container orchestration platform, originally built by Google
it is generic, portable, and cloud-agnostic
it automates deployment, scaling, and management of containerised applications
declarative model - you describe desired state in YAML, Kubernetes continuously reconciles actual state to match

________________________________________________________________________________________________________________
ARCHITECTURE
________________________________________________________________________________________________________________

Control Plane (the brain of the cluster)
- kube-apiserver       - front door to the cluster, exposes the Kubernetes REST API, validates and processes requests
                         all kubectl commands and internal components go through it, stateless (can run multiple replicas)
- etcd                 - distributed key-value store, the ONLY place Kubernetes stores state
                         uses Raft consensus, always run odd number (3, 5) in production, back up regularly
                         backup: etcdctl snapshot save backup.db
- kube-scheduler       - watches for unscheduled pods, assigns them to nodes
                         two phases: filtering (find feasible nodes) → scoring (rank and pick best)
- kube-controller-manager - runs all built-in controllers in one process
                         deployment controller, replicaset controller, node controller, job controller, etc.
                         each controller runs a reconciliation loop (watch → compare → act)
- cloud-controller-manager - bridges Kubernetes with cloud providers (AWS, GCP, Azure)
                         handles provisioning load balancers, volumes, node lifecycle on cloud

Data Plane (Worker Node - where containers actually run)
- kubelet              - agent on every node, receives PodSpecs from API server
                         ensures containers are running and healthy
                         talks to container runtime via CRI (Container Runtime Interface)
- kube-proxy           - maintains iptables/ipvs rules for Service routing
                         routes traffic from Service ClusterIP to correct Pod endpoints
- container runtime    - what actually runs containers (containerd, CRI-O)
                         Docker Engine is no longer directly supported (replaced by containerd)
- CNI plugin           - Container Network Interface, provides pod networking (Calico, Cilium, Flannel, Weave)

________________________________________________________________________________________________________________
CLUSTER SETUP
________________________________________________________________________________________________________________

ways to create a kubernetes cluster:
1. minikube  - local single-node cluster for development
               minikube start --driver=docker
               minikube stop
               minikube delete
               minikube dashboard            // open web UI
               minikube tunnel               // expose LoadBalancer services locally
               minikube addons enable ingress
               minikube addons enable metrics-server
               minikube addons enable dashboard
               minikube addons enable registry

2. kind      - Kubernetes in Docker, multi-node cluster as Docker containers, great for CI
   // kind cluster config
   apiVersion: kind.x-k8s.io/v1alpha4
   kind: Cluster
   nodes:
     - role: control-plane
       image: kindest/node:v1.31.2
       extraPortMappings:
         - containerPort: 80
           hostPort: 80
           protocol: TCP
         - containerPort: 443
           hostPort: 443
           protocol: TCP
     - role: worker
       image: kindest/node:v1.31.2
     - role: worker
       image: kindest/node:v1.31.2

3. kubeadm   - bootstrap a production-grade cluster on existing machines
               master node: kubeadm init
               worker nodes: kubeadm join <control-plane-host>:<port> --token <token> --discovery-token-ca-cert-hash sha256:<hash>

4. managed   - EKS (AWS), GKE (Google), AKS (Azure) - cloud providers manage control plane

________________________________________________________________________________________________________________
KUBECTL - COMMAND LINE TOOL
________________________________________________________________________________________________________________

kubeconfig - stores cluster credentials and context, default: ~/.kube/config
             has three parts: clusters (API addresses), users (credentials), contexts (cluster+user+namespace combo)

kubectl config get-contexts                          // list all contexts
kubectl config use-context <context-name>            // switch cluster
kubectl config set-context --current --namespace=<ns> // set default namespace

kubectl get nodes                                    // list all nodes
kubectl get nodes -o wide                            // with IPs and OS info
kubectl describe node <node-name>                    // detailed node info

kubectl get pods                                     // list pods in default namespace
kubectl get pods -n <namespace>                      // list pods in a namespace
kubectl get pods -A                                  // list pods across all namespaces
kubectl get pods -o wide                             // with node and IP info
kubectl get pods -o yaml                             // full YAML output
kubectl get pods --show-labels                       // show labels
kubectl get pods -l app=my-app                       // filter by label

kubectl describe pod <pod-name>                      // full pod details + events (best debugging tool)
kubectl logs <pod-name>                              // view pod logs
kubectl logs <pod-name> -f                           // follow logs (tail -f)
kubectl logs <pod-name> -c <container-name>          // specific container logs
kubectl logs <pod-name> --previous                   // logs from previous crashed container

kubectl exec -it <pod-name> -- /bin/bash             // shell into a container
kubectl exec -it <pod-name> -c <container> -- bash   // shell into specific container
kubectl exec <pod-name> -- <command>                 // run a command
kubectl cp <local-file> <pod-name>:<pod-path>        // copy file to pod
kubectl cp <pod-name>:<pod-path> <local-file>        // copy file from pod

kubectl apply -f <filename>.yaml                     // create or update from YAML (preferred)
kubectl create -f <filename>.yaml                    // create only (fails if exists)
kubectl delete -f <filename>.yaml                    // delete all resources in YAML
kubectl delete pod <pod-name>                        // delete by name
kubectl delete pod <pod-name> --grace-period=0       // force delete immediately

kubectl port-forward pod/<pod-name> 8080:80          // forward local port to pod
kubectl port-forward svc/<svc-name> 8080:80          // forward local port to service
kubectl port-forward svc/<svc-name> 8080:80 --address 0.0.0.0  // expose on all interfaces

kubectl rollout status deployment/<name>             // watch rollout progress
kubectl rollout history deployment/<name>            // view revision history
kubectl rollout undo deployment/<name>               // roll back one version
kubectl rollout undo deployment/<name> --to-revision=2  // roll back to specific revision
kubectl rollout pause deployment/<name>              // pause a rollout
kubectl rollout resume deployment/<name>             // resume a paused rollout

kubectl scale deployment <name> --replicas=5         // scale a deployment
kubectl set image deployment/<name> <container>=<image>:<tag>  // update container image
kubectl label pod <pod-name> env=production          // add label
kubectl annotate pod <pod-name> team=backend         // add annotation

kubectl top nodes                                    // resource usage of nodes (requires metrics-server)
kubectl top pods                                     // resource usage of pods
kubectl top pods -n <namespace>

kubectl diff -f file.yaml                            // preview changes before applying
kubectl apply --dry-run=client -f file.yaml          // validate YAML without applying
kubectl explain deployment.spec                      // in-terminal field documentation
kubectl api-resources                                // list all resource types
kubectl api-versions                                 // list all API versions

// install metrics-server (required for kubectl top)
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml

________________________________________________________________________________________________________________
YAML - MANIFESTS
________________________________________________________________________________________________________________

manifest - yaml file that defines desired state of a resource
yaml basics:
  - list items start with a dash (-)
  - key: value pairs separated by colon
  - indentation matters (use spaces, never tabs)
  - strings can be quoted or unquoted
  - # for comments

anatomy of every kubernetes yaml:
  apiVersion: apps/v1         // which API group and version
  kind: Deployment            // resource type
  metadata:                   // name, namespace, labels, annotations
    name: my-app
    namespace: default
    labels:
      app: my-app
    annotations:
      description: "my application"
  spec:                       // desired state (YOU write this)
    ...
  status:                     // actual state (Kubernetes writes this, never write it yourself)
    ...

multi-document YAML - separate resources with ---
  ---
  apiVersion: v1
  kind: Service
  ...
  ---
  apiVersion: apps/v1
  kind: Deployment
  ...

________________________________________________________________________________________________________________
NAMESPACES
________________________________________________________________________________________________________________

namespaces - logical partitioning of cluster resources, virtual clusters within a cluster
             names must be unique within a namespace, can repeat across namespaces
             resources: pods, services, deployments, configmaps, secrets, etc.

default namespaces:
  default        - where resources go if no namespace specified
  kube-system    - kubernetes system components (apiserver, etcd, coredns, etc.)
  kube-public    - publicly readable, rarely used
  kube-node-lease - node heartbeat objects, improves node failure detection

// create namespace
apiVersion: v1
kind: Namespace
metadata:
  name: my-namespace

kubectl create ns my-namespace                    // imperative
kubectl get namespaces                            // list namespaces
kubectl delete namespace my-namespace             // delete (deletes ALL resources inside!)

// all kubectl commands accept -n <namespace>
kubectl get pods -n my-namespace
kubectl get all -n my-namespace                   // get all resource types in namespace

________________________________________________________________________________________________________________
PODS
________________________________________________________________________________________________________________

pod - smallest deployable unit in Kubernetes
      one or more containers sharing: same network namespace (same IP), same storage volumes
      containers in a pod can reach each other via localhost
      you almost never create bare pods - use controllers (Deployment, StatefulSet) instead
      bare pods are NOT rescheduled if they die or if their node fails

// minimal pod manifest
apiVersion: v1
kind: Pod
metadata:
  name: my-pod
  namespace: my-namespace
  labels:
    app: my-app
spec:
  containers:
    - name: my-container
      image: nginx:1.25
      ports:
        - containerPort: 80

// multi-container pod (one-container-per-pod is recommended but not required)
apiVersion: v1
kind: Pod
metadata:
  name: multi-pod
spec:
  containers:
    - name: web
      image: nginx
      ports:
        - containerPort: 80
    - name: redis
      image: redis
      ports:
        - containerPort: 6379

// pod with environment variables
spec:
  containers:
    - name: app
      image: my-app:latest
      env:
        - name: DATABASE_HOST
          value: "localhost"
        - name: APP_ENV
          value: "production"
        - name: SECRET_KEY
          valueFrom:
            secretKeyRef:
              name: my-secret
              key: secret-key

POD LIFECYCLE
  phases:
    Pending     - pod accepted, waiting to be scheduled or image being pulled
    Running     - at least one container is running
    Succeeded   - all containers exited 0 (for Jobs/batch)
    Failed      - at least one container exited non-zero
    Unknown     - node lost contact with API server

  container states: Waiting | Running | Terminated

  restart policies (spec.restartPolicy):
    Always     - restart on any exit (default, used with Deployments)
    OnFailure  - restart only on non-zero exit (used with Jobs)
    Never      - never restart (one-shot tasks)

  restart backoff: 10s → 20s → 40s → ... capped at 300s (5 min), resets after 10 min of healthy runtime

  termination flow:
    1. SIGTERM sent to container
    2. terminationGracePeriodSeconds countdown begins (default 30s)
    3. preStop hook runs (if defined)
    4. after grace period, SIGKILL sent
    5. pod removed from all service endpoints immediately on deletion

________________________________________________________________________________________________________________
INIT CONTAINERS
________________________________________________________________________________________________________________

init containers - run sequentially before main containers start, must complete successfully
                  if init container fails, pod is restarted (per restartPolicy)
                  use for: waiting for DB, cloning config, running migrations, setting permissions

// pod with init container
apiVersion: v1
kind: Pod
metadata:
  name: app-with-init
spec:
  initContainers:
    - name: wait-for-db
      image: busybox
      command: ['sh', '-c', 'until nc -z db-service 5432; do echo waiting for db; sleep 2; done']
    - name: run-migrations
      image: my-app:latest
      command: ['python', 'manage.py', 'migrate']
  containers:
    - name: app
      image: my-app:latest
      ports:
        - containerPort: 8000

init container status during debugging:
  Init:0/2     - waiting, 0 of 2 init containers completed
  Init:1/2     - 1 of 2 completed
  Init:Error   - init container failed
  Init:CrashLoopBackOff - init container keeps failing

kubectl logs <pod-name> -c <init-container-name>   // view init container logs

________________________________________________________________________________________________________________
SIDECAR CONTAINERS
________________________________________________________________________________________________________________

sidecar containers - run alongside main container for the entire pod lifetime
                     defined as initContainers with restartPolicy: Always
                     start before main containers, stay running until main containers finish
                     support probes (unlike regular init containers)
                     restart independently of main container
                     use for: log shippers (Fluentd), proxies (Envoy), config sync

// pod with sidecar
apiVersion: v1
kind: Pod
metadata:
  name: app-with-sidecar
spec:
  restartPolicy: OnFailure
  initContainers:
    - name: logging-sidecar
      image: fluent/fluent-bit:1.8
      restartPolicy: Always      // marks this as a sidecar - stays running forever
  containers:
    - name: main-app
      image: nginx:1.14.2

________________________________________________________________________________________________________________
EPHEMERAL CONTAINERS
________________________________________________________________________________________________________________

ephemeral containers - debug containers injected into a running pod
                       cannot be specified at pod creation, cannot be removed once added
                       no ports, no resources, not restarted
                       use for: debugging distroless images that have no shell

kubectl debug -it <pod-name> --image=busybox --target=<container-name>
// injects a busybox container into the running pod for debugging

________________________________________________________________________________________________________________
CONTAINER LIFECYCLE HOOKS
________________________________________________________________________________________________________________

two hooks available per container:
  postStart - runs immediately after container is created
              runs CONCURRENTLY with container ENTRYPOINT (not guaranteed to run first)
              container stays in "starting" state until hook completes
  preStop   - runs immediately before container is terminated
              blocks SIGTERM until hook completes (or grace period expires)
              use for graceful shutdown: drain connections, flush writes

hook handler types:
  exec  - run a command inside the container
  http  - make an HTTP request
  sleep - pause for a duration

// pod with lifecycle hooks
apiVersion: v1
kind: Pod
metadata:
  name: lifecycle-demo
spec:
  containers:
    - name: app
      image: nginx
      lifecycle:
        postStart:
          exec:
            command: ["/bin/sh", "-c", "echo started > /tmp/started"]
        preStop:
          exec:
            command: ["/bin/sh", "-c", "nginx -s quit; while killall -0 nginx; do sleep 1; done"]

________________________________________________________________________________________________________________
RESOURCE REQUESTS & LIMITS
________________________________________________________________________________________________________________

requests - the minimum resources Kubernetes reserves for the container on the node
           used for SCHEDULING decisions (scheduler looks for nodes with enough free capacity)
limits   - maximum resources the container is allowed to use
           exceeding memory limit → container is OOMKilled (killed and restarted)
           exceeding cpu limit → container is CPU throttled (not killed)

cpu units:  1 = 1 core = 1000m (millicores)
            500m = 0.5 cores
            100m = 0.1 cores
memory:     128Mi, 256Mi, 1Gi, 2Gi (Mi = mebibytes, Gi = gibibytes)

QoS classes (determined automatically by Kubernetes):
  Guaranteed  - requests == limits for ALL containers → highest priority, last to be evicted
  Burstable   - requests < limits for some containers → medium priority
  BestEffort  - no requests or limits set → lowest priority, evicted first under pressure

// pod with resource requests and limits
apiVersion: v1
kind: Pod
metadata:
  name: resource-pod
spec:
  containers:
    - name: app
      image: nginx
      ports:
        - containerPort: 80
      resources:
        requests:
          memory: "64Mi"
          cpu: "250m"      // 0.25 cores guaranteed
        limits:
          memory: "128Mi"
          cpu: "500m"      // 0.5 cores maximum

________________________________________________________________________________________________________________
PROBES
________________________________________________________________________________________________________________

probes - periodic health checks performed by the kubelet on containers

livenessProbe  - is the container alive?
                 if it fails → container is killed and restarted (per restartPolicy)
                 use for: detecting deadlocks, hung processes that need a restart

readinessProbe - is the container ready to receive traffic?
                 if it fails → pod is REMOVED from service endpoints (traffic stops)
                 container is NOT killed, pod stays Running but marked not-ready
                 use for: slow startup, temporary unavailability

startupProbe   - is the app finished starting?
                 disables liveness and readiness probes until it passes
                 use for: slow-starting containers that would fail liveness before they are ready

probe types:
  httpGet   - sends HTTP GET, success = status 200-399
  tcpSocket - tries to open TCP connection, success = connection established
  exec      - runs a command inside container, success = exit code 0
  grpc      - sends gRPC health check request

probe fields:
  initialDelaySeconds  - wait before starting probes (default: 0)
  periodSeconds        - how often to probe (default: 10)
  timeoutSeconds       - timeout per probe attempt (default: 1)
  failureThreshold     - consecutive failures before action taken (default: 3)
  successThreshold     - consecutive successes to consider healthy (default: 1)

// pod with all three probe types
apiVersion: v1
kind: Pod
metadata:
  name: probed-pod
spec:
  containers:
    - name: app
      image: my-app:latest
      ports:
        - containerPort: 8080
      resources:
        requests:
          memory: "64Mi"
          cpu: "250m"
        limits:
          memory: "128Mi"
          cpu: "500m"
      startupProbe:
        httpGet:
          path: /health
          port: 8080
        failureThreshold: 30     // allow up to 30*10s = 300s to start
        periodSeconds: 10
      livenessProbe:
        httpGet:
          path: /health
          port: 8080
        initialDelaySeconds: 0
        periodSeconds: 10
        timeoutSeconds: 5
        failureThreshold: 3
      readinessProbe:
        httpGet:
          path: /ready
          port: 8080
        initialDelaySeconds: 5
        periodSeconds: 5
        failureThreshold: 3
      // exec probe example
      livenessProbe:
        exec:
          command:
            - cat
            - /tmp/healthy
        initialDelaySeconds: 5
        periodSeconds: 10
      // tcpSocket probe example
      readinessProbe:
        tcpSocket:
          port: 5432
        initialDelaySeconds: 10
        periodSeconds: 5

________________________________________________________________________________________________________________
LABELS & SELECTORS
________________________________________________________________________________________________________________

labels - key/value pairs attached to objects for identification and grouping
         used by: services to find pods, deployments to manage replicasets, selectors in kubectl

annotations - non-identifying metadata for tools and humans
              used by: ingress controllers, CI/CD, monitoring tools, documentation

// labels
metadata:
  labels:
    app: my-app
    env: production
    version: v2
    tier: frontend

kubectl get pods -l app=my-app                         // equality-based selector
kubectl get pods -l "env in (prod, staging)"           // set-based selector
kubectl get pods -l app=my-app,env=production          // multiple selectors (AND)
kubectl label pod my-pod release=stable                // add label
kubectl label pod my-pod release-                      // remove label
kubectl get pods --selector app=my-app                 // same as -l

________________________________________________________________________________________________________________
REPLICASET
________________________________________________________________________________________________________________

ReplicaSet - ensures a specified number of pod replicas are always running
             replaces old ReplicationController
             you almost never create ReplicaSets directly - Deployments manage them
             selector must match pod template labels

// replicaset manifest
apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: my-rs
  namespace: my-namespace
spec:
  replicas: 3
  selector:
    matchLabels:
      app: my-app
  template:               // pod template
    metadata:
      labels:
        app: my-app
    spec:
      containers:
        - name: app
          image: nginx:1.25
          ports:
            - containerPort: 80

kubectl get rs                           // list replicasets
kubectl describe rs my-rs                // details
kubectl scale rs my-rs --replicas=5      // scale

________________________________________________________________________________________________________________
DEPLOYMENTS
________________________________________________________________________________________________________________

Deployment - manages a ReplicaSet, which manages Pods
             handles rolling updates, rollbacks, scaling
             most common workload resource
             rolling update ensures zero downtime: starts new pods before stopping old ones

// deployment manifest
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-deployment
  namespace: my-namespace
  labels:
    app: my-app
spec:
  replicas: 3
  selector:             // MUST match pod template labels
    matchLabels:
      app: my-app
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1           // max extra pods above desired (can be number or %)
      maxUnavailable: 0     // max pods that can be unavailable (can be number or %)
  minReadySeconds: 10       // wait 10s after pod is ready before marking as available
  revisionHistoryLimit: 5   // keep last 5 revision history (for rollbacks)
  progressDeadlineSeconds: 600  // fail rollout if not progressed in 600s
  template:
    metadata:
      labels:
        app: my-app
    spec:
      containers:
        - name: my-container
          image: nginx:1.25
          ports:
            - containerPort: 80
          resources:
            requests:
              memory: "64Mi"
              cpu: "250m"
            limits:
              memory: "128Mi"
              cpu: "500m"

strategy types:
  RollingUpdate - default, replaces pods one at a time, zero downtime
  Recreate      - kills ALL old pods first, then creates new ones (causes downtime, use for dev)

kubectl scale deployment my-deployment --replicas=5 -n my-namespace
kubectl set image deployment/my-deployment my-container=nginx:1.26 -n my-namespace
kubectl rollout status deployment/my-deployment
kubectl rollout history deployment/my-deployment
kubectl rollout undo deployment/my-deployment
kubectl rollout undo deployment/my-deployment --to-revision=2
kubectl rollout pause deployment/my-deployment
kubectl rollout resume deployment/my-deployment
kubectl get pods -n my-namespace -o wide

________________________________________________________________________________________________________________
STATEFULSET
________________________________________________________________________________________________________________

StatefulSet - manages stateful applications with guaranteed ordering and uniqueness
              unlike Deployment: pods have stable, persistent identities
              use for: databases (PostgreSQL, MySQL, Cassandra), queues (Kafka, RabbitMQ), Zookeeper

what StatefulSet provides:
  - stable unique pod names: my-db-0, my-db-1, my-db-2 (survives rescheduling)
  - stable network identities: each pod has its own DNS entry via headless service
    my-db-0.my-headless-svc.namespace.svc.cluster.local
  - ordered deployment: 0 starts first, must be Running before 1 starts
  - ordered deletion: 2 deleted first, then 1, then 0
  - per-pod persistent storage via volumeClaimTemplates
  - deleting StatefulSet does NOT delete PVCs (data safety)

headless service (required) - clusterIP: None, provides DNS but no virtual IP
                               needed for pod-to-pod communication by stable hostname

// statefulset manifest with headless service
apiVersion: v1
kind: Service
metadata:
  name: my-db-headless
  labels:
    app: my-db
spec:
  clusterIP: None       // headless - no virtual IP, direct pod DNS resolution
  selector:
    app: my-db
  ports:
    - port: 5432
      name: postgres
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: my-db
spec:
  serviceName: "my-db-headless"    // must match headless service name
  replicas: 3
  selector:
    matchLabels:
      app: my-db
  template:
    metadata:
      labels:
        app: my-db
    spec:
      containers:
        - name: postgres
          image: postgres:14
          ports:
            - containerPort: 5432
          env:
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: postgres-secret
                  key: password
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:            // creates a separate PVC for EACH pod
    - metadata:
        name: data
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: standard
        resources:
          requests:
            storage: 10Gi

pod management policies:
  OrderedReady  - default, sequential start and stop
  Parallel      - start/stop all pods simultaneously (ignores ordering)

update strategies:
  RollingUpdate  - default, updates one pod at a time from highest to lowest ordinal
  OnDelete       - pods only updated when manually deleted

kubectl get statefulset
kubectl scale statefulset my-db --replicas=5
kubectl delete statefulset my-db                 // does NOT delete PVCs
kubectl delete pvc data-my-db-0                 // delete PVC manually

________________________________________________________________________________________________________________
DAEMONSET
________________________________________________________________________________________________________________

DaemonSet - ensures exactly ONE pod runs on EVERY node (or a subset of nodes)
            when a new node joins the cluster, DaemonSet automatically schedules a pod on it
            when a node is removed, the pod is garbage collected
            use for: log collectors (Fluentd, Logstash), metrics agents (Prometheus Node Exporter),
                     security agents, CNI network plugins, storage daemons

// daemonset manifest
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: fluentd
  namespace: kube-system
spec:
  selector:
    matchLabels:
      app: fluentd
  template:
    metadata:
      labels:
        app: fluentd
    spec:
      tolerations:             // allow scheduling on master nodes too
        - key: node-role.kubernetes.io/control-plane
          operator: Exists
          effect: NoSchedule
      containers:
        - name: fluentd
          image: fluent/fluentd:v1.14
          resources:
            limits:
              memory: 200Mi
            requests:
              cpu: 100m
              memory: 200Mi
          volumeMounts:
            - name: varlog
              mountPath: /var/log
      volumes:
        - name: varlog
          hostPath:
            path: /var/log

// run daemonset only on specific nodes using nodeSelector
spec:
  template:
    spec:
      nodeSelector:
        node-type: gpu

update strategies:
  RollingUpdate  - default, updates one node at a time
  OnDelete       - only updates when pods are manually deleted

kubectl get daemonset
kubectl get daemonset -n kube-system
kubectl rollout status daemonset/fluentd

________________________________________________________________________________________________________________
JOB
________________________________________________________________________________________________________________

Job - runs a task that must complete successfully once (or limited number of times)
      unlike Deployments: does not keep running continuously after completion
      if pod fails, Kubernetes retries up to backoffLimit times
      use for: database migrations, batch processing, one-off scripts, data transforms

// basic job
apiVersion: batch/v1
kind: Job
metadata:
  name: my-job
spec:
  completions: 1             // how many pods must succeed (default 1)
  parallelism: 1             // how many pods run in parallel (default 1)
  backoffLimit: 4            // retry up to 4 times on failure
  ttlSecondsAfterFinished: 100  // auto-delete job 100s after completion
  template:
    spec:
      restartPolicy: OnFailure  // OnFailure or Never (not Always)
      containers:
        - name: batch-job
          image: busybox
          command: ["sh", "-c", "echo processing data && sleep 30 && echo done"]

// job with backups and volumes
apiVersion: batch/v1
kind: Job
metadata:
  name: backup-job
spec:
  completions: 1
  backoffLimit: 3
  template:
    spec:
      restartPolicy: OnFailure
      containers:
        - name: backup
          image: my-backup-tool:latest
          command:
            - /bin/sh
            - -c
            - |
              mkdir -p /backup-data &&
              cp -r /source-data /backup-data &&
              echo "backup completed"
          volumeMounts:
            - name: source
              mountPath: /source-data
            - name: backup
              mountPath: /backup-data
      volumes:
        - name: source
          hostPath:
            path: /data
            type: Directory
        - name: backup
          hostPath:
            path: /backups
            type: DirectoryOrCreate

// parallel job patterns:
// 1. fixed completion count - completions: N, parallelism: P (run P at a time until N succeed)
// 2. work queue - completions not set, pods read from queue, stop when queue is empty
// 3. indexed job - each pod gets a unique index (JOB_COMPLETION_INDEX env var)

kubectl get jobs
kubectl get job my-job -o wide
kubectl describe job my-job
kubectl logs job/my-job
kubectl delete job my-job

________________________________________________________________________________________________________________
CRONJOB
________________________________________________________________________________________________________________

CronJob - creates Jobs on a cron schedule
          cron syntax: minute hour day-of-month month day-of-week
          "0 * * * *" = every hour at :00
          "*/5 * * * *" = every 5 minutes
          "0 9 * * 1-5" = weekdays at 9am
          "0 0 * * *" = daily at midnight

// cronjob manifest
apiVersion: batch/v1
kind: CronJob
metadata:
  name: hourly-report
spec:
  schedule: "0 * * * *"
  concurrencyPolicy: Forbid        // Allow | Forbid | Replace
  startingDeadlineSeconds: 60      // if missed, fail if not started within 60s
  successfulJobsHistoryLimit: 3    // keep last 3 successful jobs (default 3)
  failedJobsHistoryLimit: 1        // keep last 1 failed job (default 1)
  suspend: false                   // set true to pause all future runs
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          restartPolicy: OnFailure
          containers:
            - name: reporter
              image: my-reporter:latest
              command: ["python", "generate_report.py"]

concurrencyPolicy:
  Allow    - default, allows concurrent job runs
  Forbid   - skips new job if previous is still running
  Replace  - cancels current job and starts new one

kubectl get cronjobs
kubectl get cronjob hourly-report
kubectl describe cronjob hourly-report
kubectl delete cronjob hourly-report

// manually trigger a cronjob immediately
kubectl create job --from=cronjob/hourly-report manual-run-1

________________________________________________________________________________________________________________
SERVICES (NETWORKING)
________________________________________________________________________________________________________________

Service - provides a stable virtual IP and DNS name for a set of pods
          pods have ephemeral IPs that change, Service IPs are permanent
          uses label selector to find target pods
          kube-proxy programs iptables/ipvs rules on each node to route traffic

Service DNS format:
  <service-name>.<namespace>.svc.cluster.local
  within same namespace: <service-name> is enough

// basic service (ClusterIP)
apiVersion: v1
kind: Service
metadata:
  name: my-service
  namespace: my-namespace
spec:
  selector:
    app: my-app            // routes to pods with this label
  ports:
    - protocol: TCP
      port: 80             // port the service is available on
      targetPort: 8080     // port on the pod/container
      name: http
  type: ClusterIP          // default

service types:
1. ClusterIP (default)
   - virtual IP only accessible inside the cluster
   - use for: internal microservice communication
   // get inside cluster: curl http://my-service:80
   // or: curl http://my-service.my-namespace.svc.cluster.local:80

2. NodePort
   - exposes service on a static port (30000-32767) on EVERY node's external IP
   - traffic: NodeIP:NodePort → Service → Pod
   - use for: development, when no cloud load balancer available
   apiVersion: v1
   kind: Service
   metadata:
     name: my-nodeport-svc
   spec:
     selector:
       app: my-app
     ports:
       - protocol: TCP
         port: 80
         targetPort: 8080
         nodePort: 30080     // optional, auto-assigned if omitted (30000-32767)
     type: NodePort

3. LoadBalancer
   - provisions a cloud load balancer (AWS ELB, GCP LB, Azure LB) automatically
   - cloud assigns an external IP, all traffic routes through it
   - use for: production external access on cloud
   - superset of NodePort (also creates NodePort)
   apiVersion: v1
   kind: Service
   metadata:
     name: my-lb-svc
   spec:
     selector:
       app: my-app
     ports:
       - port: 80
         targetPort: 8080
     type: LoadBalancer

4. ExternalName
   - maps a service to an external DNS name (CNAME record in CoreDNS)
   - no proxying, no pods needed, no selector
   - use for: accessing external databases by internal cluster name
   apiVersion: v1
   kind: Service
   metadata:
     name: external-db
   spec:
     type: ExternalName
     externalName: my-database.rds.amazonaws.com

// headless service (ClusterIP: None)
// returns individual pod IPs instead of virtual IP
// used by StatefulSets for pod-to-pod DNS
apiVersion: v1
kind: Service
metadata:
  name: my-headless
spec:
  clusterIP: None
  selector:
    app: my-app
  ports:
    - port: 5432

// multi-port service
apiVersion: v1
kind: Service
metadata:
  name: multi-port-svc
spec:
  selector:
    app: my-app
  ports:
    - name: http
      port: 80
      targetPort: 8080
    - name: https
      port: 443
      targetPort: 8443
    - name: metrics
      port: 9090
      targetPort: 9090

// service without selector (for external endpoints)
apiVersion: v1
kind: Service
metadata:
  name: external-service
spec:
  ports:
    - port: 3306
---
apiVersion: v1
kind: Endpoints
metadata:
  name: external-service     // must match service name
subsets:
  - addresses:
      - ip: 192.168.1.100    // external IP
    ports:
      - port: 3306

kubectl get services
kubectl get svc -n my-namespace
kubectl describe svc my-service
kubectl get endpoints my-service    // see actual pod IPs behind service

// port forwarding (for local testing without Ingress)
kubectl port-forward svc/my-service 8080:80 -n my-namespace
kubectl port-forward svc/my-service 8080:80 --address 0.0.0.0   // expose on all interfaces

________________________________________________________________________________________________________________
INGRESS
________________________________________________________________________________________________________________

Ingress - manages external access to Services, typically HTTP/HTTPS
          supports: host-based routing, path-based routing, TLS termination
          requires an Ingress Controller to function (Ingress alone does nothing)
          NOTE: The Ingress API is no longer being actively developed (use Gateway API for new projects)

ingress controllers - software that reads Ingress resources and configures a load balancer
  popular: NGINX Ingress Controller, Traefik, AWS ALB Controller, GCE, HAProxy, Kong
  install in cluster, then Ingress resources are processed

// enable ingress in minikube
minikube addons enable ingress

// simple ingress - single service
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: my-ingress
  namespace: my-namespace
  annotations:
    nginx.ingress.kubernetes.io/rewrite-target: /    // nginx-specific annotation
spec:
  ingressClassName: nginx           // which ingress controller to use
  rules:
    - host: myapp.example.com
      http:
        paths:
          - path: /
            pathType: Prefix       // Prefix | Exact | ImplementationSpecific
            backend:
              service:
                name: my-service
                port:
                  number: 80

// path-based routing - multiple services on same host
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: path-ingress
spec:
  ingressClassName: nginx
  rules:
    - host: myapp.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: api-service
                port:
                  number: 80
          - path: /web
            pathType: Prefix
            backend:
              service:
                name: web-service
                port:
                  number: 80
          - path: /
            pathType: Prefix
            backend:
              service:
                name: default-service
                port:
                  number: 80

// host-based routing - different domains to different services
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: host-ingress
spec:
  ingressClassName: nginx
  rules:
    - host: api.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: api-service
                port:
                  number: 80
    - host: dashboard.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: dashboard-service
                port:
                  number: 80

// ingress with TLS
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: tls-ingress
spec:
  ingressClassName: nginx
  tls:
    - hosts:
        - myapp.example.com
      secretName: my-tls-secret    // Secret of type kubernetes.io/tls with cert + key
  rules:
    - host: myapp.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: my-service
                port:
                  number: 80

pathType values:
  Prefix             - matches if URL starts with path (/api matches /api, /api/users, /api/v2)
  Exact              - matches only exact path (/api matches ONLY /api, not /api/users)
  ImplementationSpecific - controller decides, use for regex or other patterns

kubectl get ingress
kubectl describe ingress my-ingress    // shows rules and backend status

________________________________________________________________________________________________________________
NETWORK POLICY
________________________________________________________________________________________________________________

NetworkPolicy - firewall rules for pod-to-pod and pod-to-external traffic
                by default ALL pods can talk to ALL pods (no isolation)
                once ANY NetworkPolicy selects a pod, all traffic NOT explicitly allowed is denied
                policies are ADDITIVE - if multiple policies match, union of all rules applies
                requires a CNI plugin that supports NetworkPolicy (Calico, Cilium, Antrea, Weave)
                Flannel does NOT support NetworkPolicy

// default deny ALL ingress to a namespace (best practice baseline)
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-ingress
  namespace: my-namespace
spec:
  podSelector: {}              // empty selector = applies to ALL pods in namespace
  policyTypes:
    - Ingress                  // block all inbound traffic

// default deny ALL egress from a namespace
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-egress
  namespace: my-namespace
spec:
  podSelector: {}
  policyTypes:
    - Egress

// allow only frontend pods to access backend pods on port 8080
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-frontend-to-backend
  namespace: my-namespace
spec:
  podSelector:
    matchLabels:
      app: backend             // this policy applies to backend pods
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: frontend    // only allow from pods labeled app=frontend
      ports:
        - protocol: TCP
          port: 8080

// allow traffic from a specific namespace
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-from-monitoring
spec:
  podSelector:
    matchLabels:
      app: my-app
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              kubernetes.io/metadata.name: monitoring
        - podSelector:          // AND - must match both namespace AND pod label
            matchLabels:
              app: prometheus
      ports:
        - port: 9090

// allow egress to external IP ranges and DNS
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-egress-external
spec:
  podSelector:
    matchLabels:
      app: my-app
  policyTypes:
    - Egress
  egress:
    - to:
        - ipBlock:
            cidr: 10.0.0.0/24        // allow to this IP range
            except:
              - 10.0.0.5/32          // except this specific IP
      ports:
        - port: 443
    - ports:                         // allow DNS (always needed if using egress policies)
        - port: 53
          protocol: UDP
        - port: 53
          protocol: TCP

selectors available in NetworkPolicy:
  podSelector         - select pods by labels (within same namespace)
  namespaceSelector   - select entire namespaces by labels
  ipBlock             - select by CIDR range

kubectl get networkpolicy -n my-namespace
kubectl describe networkpolicy my-policy

________________________________________________________________________________________________________________
DNS IN KUBERNETES
________________________________________________________________________________________________________________

CoreDNS - the cluster DNS server, runs in kube-system namespace
          automatically resolves Service and Pod names

DNS format for Services:
  <service-name>.<namespace>.svc.cluster.local    // full FQDN
  <service-name>.<namespace>                      // shorter form
  <service-name>                                  // within same namespace only

DNS format for Pods:
  <pod-ip-dashes>.<namespace>.pod.cluster.local
  10-244-1-5.default.pod.cluster.local

StatefulSet pod DNS:
  <pod-name>.<headless-service>.<namespace>.svc.cluster.local
  my-db-0.my-headless.default.svc.cluster.local

// custom DNS config in pod
spec:
  dnsPolicy: ClusterFirst    // ClusterFirst | Default | None | ClusterFirstWithHostNet
  dnsConfig:
    nameservers:
      - 8.8.8.8
    searches:
      - my-namespace.svc.cluster.local
    options:
      - name: ndots
        value: "2"

kubectl get svc -n kube-system    // see kube-dns service
kubectl exec -it my-pod -- nslookup my-service   // test DNS resolution
kubectl exec -it my-pod -- cat /etc/resolv.conf   // view DNS config

________________________________________________________________________________________________________________
CONFIGMAP
________________________________________________________________________________________________________________

ConfigMap - stores non-sensitive configuration data as key-value pairs
            decouples config from container image
            data cannot exceed 1 MiB
            NOT for secrets or sensitive data

// create configmap - from literal values
kubectl create configmap my-config --from-literal=DB_HOST=localhost --from-literal=APP_PORT=8080

// create configmap - from file
kubectl create configmap my-config --from-file=config.properties
kubectl create configmap my-config --from-file=mykey=config.properties   // custom key name

// configmap manifest
apiVersion: v1
kind: ConfigMap
metadata:
  name: my-config
  namespace: my-namespace
data:
  DB_HOST: "localhost"
  DB_PORT: "5432"
  APP_ENV: "production"
  config.yaml: |               // multi-line value using | (literal block scalar)
    server:
      port: 8080
      debug: false
    database:
      host: localhost
      port: 5432

// immutable configmap (prevents accidental changes, improves performance at scale)
apiVersion: v1
kind: ConfigMap
metadata:
  name: my-config
data:
  key: value
immutable: true

consuming configmap - method 1: all keys as environment variables
spec:
  containers:
    - name: app
      image: my-app
      envFrom:
        - configMapRef:
            name: my-config     // injects ALL keys from ConfigMap as env vars

consuming configmap - method 2: specific key as environment variable
spec:
  containers:
    - name: app
      image: my-app
      env:
        - name: DB_HOST
          valueFrom:
            configMapKeyRef:
              name: my-config
              key: DB_HOST
        - name: PORT
          valueFrom:
            configMapKeyRef:
              name: my-config
              key: APP_PORT

consuming configmap - method 3: mount as files in a volume
spec:
  containers:
    - name: app
      image: my-app
      volumeMounts:
        - name: config-vol
          mountPath: /etc/config     // each key becomes a file at this path
  volumes:
    - name: config-vol
      configMap:
        name: my-config

// mount specific keys only
volumes:
  - name: config-vol
    configMap:
      name: my-config
      items:
        - key: config.yaml
          path: app-config.yaml     // mount as /etc/config/app-config.yaml

NOTE: volume-mounted ConfigMaps update automatically when ConfigMap changes (with some delay)
      environment variables do NOT update - require pod restart to pick up changes

kubectl get configmaps
kubectl get cm
kubectl describe cm my-config
kubectl edit cm my-config            // edit in-place

________________________________________________________________________________________________________________
SECRETS
________________________________________________________________________________________________________________

Secret - stores sensitive data (passwords, tokens, API keys, TLS certs)
         values are base64-encoded by default (NOT encrypted)
         to actually encrypt: enable Encryption at Rest in API server config
         only sent to nodes that have pods needing them
         stored in tmpfs (RAM) on nodes, not written to disk
         best practice: use RBAC to restrict who can read secrets

secret types:
  Opaque                              - default, arbitrary user-defined data
  kubernetes.io/tls                   - TLS certificate and key
  kubernetes.io/dockerconfigjson      - Docker registry credentials
  kubernetes.io/service-account-token - service account token
  kubernetes.io/ssh-auth              - SSH credentials
  kubernetes.io/basic-auth            - basic auth credentials (user+password)

// encode values for secret (base64)
echo -n "mypassword" | base64     // output: bXlwYXNzd29yZA==
echo -n "bXlwYXNzd29yZA==" | base64 -d   // decode back

// secret manifest using data (base64-encoded values)
apiVersion: v1
kind: Secret
metadata:
  name: my-secret
  namespace: my-namespace
type: Opaque
data:
  username: YWRtaW4=            // base64("admin")
  password: bXlwYXNzd29yZA==   // base64("mypassword")

// secret manifest using stringData (plain text, auto base64-encoded by Kubernetes)
apiVersion: v1
kind: Secret
metadata:
  name: my-secret
type: Opaque
stringData:
  username: admin               // plain text - safer to write, auto-encoded
  password: mypassword
  config.yaml: |
    apiUrl: "https://my.api.com/api/v1"
    username: admin
    password: mypassword

// TLS secret (for HTTPS Ingress)
kubectl create secret tls my-tls-secret --cert=tls.crt --key=tls.key

// Docker registry secret
kubectl create secret docker-registry my-registry-secret \
  --docker-server=registry.example.com \
  --docker-username=myuser \
  --docker-password=mypassword \
  --docker-email=me@example.com

// consuming secret - as environment variables
spec:
  containers:
    - name: app
      image: my-app
      envFrom:
        - secretRef:
            name: my-secret      // ALL keys from secret as env vars
      env:
        - name: DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: my-secret
              key: password

// consuming secret - as volume files (PREFERRED - more secure than env vars)
spec:
  containers:
    - name: app
      image: my-app
      volumeMounts:
        - name: secrets-vol
          mountPath: /etc/secrets
          readOnly: true
  volumes:
    - name: secrets-vol
      secret:
        secretName: my-secret
        defaultMode: 0400        // file permissions (owner read only)

// pull image from private registry using imagePullSecrets
spec:
  imagePullSecrets:
    - name: my-registry-secret
  containers:
    - name: app
      image: registry.example.com/my-app:latest

// immutable secret
apiVersion: v1
kind: Secret
metadata:
  name: my-secret
data:
  key: dmFsdWU=
immutable: true

kubectl get secrets
kubectl describe secret my-secret       // shows metadata but NOT values
kubectl get secret my-secret -o yaml    // shows base64-encoded values
kubectl get secret my-secret -o jsonpath='{.data.password}' | base64 -d  // decode specific key

SECURITY BEST PRACTICES:
  - enable Encryption at Rest for Secrets in etcd
  - use RBAC: only pods/users that need a secret should have access
  - prefer volume mounts over environment variables (env vars visible in crash dumps)
  - set automountServiceAccountToken: false if pod doesn't need API access
  - use external secret stores (HashiCorp Vault, AWS Secrets Manager) for production
  - set immutable: true for secrets that should never change

________________________________________________________________________________________________________________
PERSISTENT VOLUMES & STORAGE
________________________________________________________________________________________________________________

the problem - container filesystems are ephemeral, data lost when container restarts
              Volumes solve this - they outlive container restarts
              PersistentVolumes solve this even across pod deletions

Volume types:
  emptyDir        - temporary, shared between containers in pod, deleted with pod
  hostPath        - mounts a directory from the node (ties pod to a node, use with caution)
  configMap       - mounts ConfigMap keys as files
  secret          - mounts Secret keys as files
  projected       - combines multiple sources (secret + configmap + serviceAccountToken) in one mount
  nfs             - NFS network share
  csi             - Container Storage Interface (AWS EBS, GCP PD, Azure Disk, etc.)
  persistentVolumeClaim - uses a PVC (see below)

// pod with emptyDir volume (shared between containers)
spec:
  volumes:
    - name: shared-data
      emptyDir: {}
  containers:
    - name: writer
      image: busybox
      command: ["sh", "-c", "echo hello > /data/message"]
      volumeMounts:
        - name: shared-data
          mountPath: /data
    - name: reader
      image: busybox
      command: ["sh", "-c", "cat /data/message"]
      volumeMounts:
        - name: shared-data
          mountPath: /data

// pod with hostPath volume
spec:
  volumes:
    - name: host-log
      hostPath:
        path: /var/log/app
        type: DirectoryOrCreate   // Directory | File | DirectoryOrCreate | FileOrCreate | Socket
  containers:
    - name: app
      volumeMounts:
        - name: host-log
          mountPath: /app/logs

PersistentVolume (PV) - a piece of storage in the cluster
                        provisioned by an admin or dynamically by a StorageClass
                        independent of any pod lifecycle

PersistentVolumeClaim (PVC) - a request for storage by a user
                              Kubernetes finds a matching PV and binds it
                              bound PVC can be used by a pod

access modes:
  ReadWriteOnce (RWO)  - one node can read/write (most cloud disks)
  ReadOnlyMany (ROX)   - many nodes can read
  ReadWriteMany (RWX)  - many nodes can read/write (NFS, Ceph)
  ReadWriteOncePod     - single pod only (strongest isolation, K8s 1.22+)

reclaim policies:
  Retain   - keep PV and data after PVC deleted, admin must manually clean up
  Delete   - auto-delete PV and underlying storage when PVC deleted (default for dynamic)
  Recycle  - deprecated, scrubs data and makes PV available again

// static provisioning - admin creates PV manually
apiVersion: v1
kind: PersistentVolume
metadata:
  name: my-pv
  labels:
    type: local
spec:
  capacity:
    storage: 10Gi
  accessModes:
    - ReadWriteOnce
  persistentVolumeReclaimPolicy: Retain
  storageClassName: local-storage
  hostPath:
    path: /data/pv

// user creates PVC to claim the PV
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: my-pvc
  namespace: my-namespace
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 5Gi           // request 5Gi from the 10Gi PV
  storageClassName: local-storage   // must match PV's storageClassName

// pod uses the PVC
spec:
  volumes:
    - name: storage
      persistentVolumeClaim:
        claimName: my-pvc
  containers:
    - name: app
      volumeMounts:
        - name: storage
          mountPath: /data

PVC lifecycle: Pending → Bound → Released → (Retain: Available | Delete: gone)

kubectl get pv                     // list persistent volumes
kubectl get pvc -n my-namespace    // list persistent volume claims
kubectl describe pvc my-pvc        // details + bound PV name

StorageClass - defines a class of storage with a provisioner
               enables DYNAMIC provisioning - PV auto-created when PVC is created
               no admin needed to pre-create PVs

// storageclass manifest
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: fast-storage
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"   // make this the default
provisioner: kubernetes.io/aws-ebs              // or docker.io/hostpath for minikube
parameters:
  type: gp3
  fsType: ext4
reclaimPolicy: Delete                           // Retain | Delete
volumeBindingMode: WaitForFirstConsumer         // Immediate | WaitForFirstConsumer
allowVolumeExpansion: true                      // allow PVC size expansion

// PVC using dynamic provisioning (just specify storageClassName)
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: dynamic-pvc
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: fast-storage
  resources:
    requests:
      storage: 20Gi

kubectl get storageclass
kubectl get sc

// projected volume - combine multiple sources
spec:
  volumes:
    - name: all-in-one
      projected:
        sources:
          - secret:
              name: my-secret
          - configMap:
              name: my-config
          - serviceAccountToken:
              path: token
              expirationSeconds: 3600
              audience: my-app

________________________________________________________________________________________________________________
RESOURCE MANAGEMENT - NAMESPACE LEVEL
________________________________________________________________________________________________________________

ResourceQuota - limits total resource consumption per namespace
                prevents one team from consuming all cluster resources

// resourcequota manifest
apiVersion: v1
kind: ResourceQuota
metadata:
  name: my-namespace-quota
  namespace: my-namespace
spec:
  hard:
    # compute resources
    requests.cpu: "4"
    requests.memory: 4Gi
    limits.cpu: "8"
    limits.memory: 8Gi
    # object count
    pods: "20"
    services: "10"
    replicationcontrollers: "5"
    secrets: "20"
    configmaps: "20"
    persistentvolumeclaims: "10"
    # storage
    requests.storage: 50Gi
    requests.ephemeral-storage: 10Gi
    limits.ephemeral-storage: 20Gi
    # service type restrictions
    services.loadbalancers: "2"
    services.nodeports: "0"

LimitRange - sets default, minimum and maximum resource limits per pod/container in a namespace
             if a pod has no resource requests, LimitRange defaults are applied

// limitrange manifest
apiVersion: v1
kind: LimitRange
metadata:
  name: my-limits
  namespace: my-namespace
spec:
  limits:
    - type: Container             // applies to each container
      default:                    // default limits if not specified
        cpu: 500m
        memory: 256Mi
      defaultRequest:             // default requests if not specified
        cpu: 100m
        memory: 128Mi
      min:                        // minimum allowed
        cpu: 50m
        memory: 64Mi
      max:                        // maximum allowed
        cpu: "2"
        memory: 1Gi
    - type: Pod                   // applies to the whole pod (sum of containers)
      max:
        cpu: "4"
        memory: 2Gi
    - type: PersistentVolumeClaim
      min:
        storage: 1Gi
      max:
        storage: 50Gi

kubectl get resourcequota -n my-namespace
kubectl describe resourcequota my-namespace-quota -n my-namespace
kubectl get limitrange -n my-namespace

________________________________________________________________________________________________________________
HORIZONTAL POD AUTOSCALER (HPA)
________________________________________________________________________________________________________________

HPA - automatically scales the number of Pod replicas based on observed metrics
      supports: CPU, memory, custom metrics (Prometheus), external metrics
      requires metrics-server installed

// basic HPA - CPU based
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: my-hpa
  namespace: my-namespace
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: my-deployment
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70      // scale up when avg CPU > 70%, scale down when < 70%

// HPA with multiple metrics (CPU + memory)
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: my-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: my-deployment
  minReplicas: 2
  maxReplicas: 20
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
  behavior:                           // control scale-up/down speed (v2)
    scaleDown:
      stabilizationWindowSeconds: 300  // wait 5 min before scaling down (prevents flapping)
      policies:
        - type: Percent
          value: 50                    // scale down at most 50% at once
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 30
      policies:
        - type: Pods
          value: 4                     // add at most 4 pods at once
          periodSeconds: 60

// create HPA imperatively
kubectl autoscale deployment my-deployment --cpu-percent=70 --min=2 --max=10

kubectl get hpa
kubectl describe hpa my-hpa

________________________________________________________________________________________________________________
POD DISRUPTION BUDGET (PDB)
________________________________________________________________________________________________________________

PodDisruptionBudget - guarantees minimum availability during VOLUNTARY disruptions
                      voluntary: node drain, cluster upgrade, admin action
                      involuntary: node failure (NOT affected by PDB)
                      essential for production deployments

// pdb using minAvailable
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: my-pdb
spec:
  minAvailable: 2          // at least 2 pods must be running at all times
  selector:
    matchLabels:
      app: my-app

// pdb using maxUnavailable
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: my-pdb
spec:
  maxUnavailable: 1        // at most 1 pod can be unavailable at once
  selector:
    matchLabels:
      app: my-app

// pdb using percentage
spec:
  minAvailable: "80%"      // at least 80% of pods must be running
  selector:
    matchLabels:
      app: my-app

kubectl get pdb
kubectl describe pdb my-pdb

________________________________________________________________________________________________________________
TAINTS & TOLERATIONS
________________________________________________________________________________________________________________

taint  - applied to a NODE, repels pods unless they explicitly tolerate it
         format: key=value:effect  OR  key:effect (no value)
toleration - applied to a POD, allows scheduling on nodes with matching taints

taint effects:
  NoSchedule        - new pods will NOT be scheduled on this node
  PreferNoSchedule  - try not to schedule but not guaranteed
  NoExecute         - new pods not scheduled AND existing pods without toleration are EVICTED

// add taint to a node
kubectl taint nodes node1 gpu=true:NoSchedule
kubectl taint nodes node1 dedicated=frontend:NoSchedule
kubectl taint nodes node1 maintenance=true:NoExecute   // evicts pods immediately

// remove taint (add - at end)
kubectl taint nodes node1 gpu=true:NoSchedule-

// pod with toleration
apiVersion: v1
kind: Pod
metadata:
  name: gpu-pod
spec:
  tolerations:
    - key: "gpu"
      operator: "Equal"
      value: "true"
      effect: "NoSchedule"
    - key: "dedicated"
      operator: "Exists"         // Exists doesn't need value
      effect: "NoSchedule"
  containers:
    - name: app
      image: tensorflow/tensorflow:latest-gpu

// tolerate NoExecute (with eviction timer)
tolerations:
  - key: "maintenance"
    operator: "Equal"
    value: "true"
    effect: "NoExecute"
    tolerationSeconds: 3600    // stay for 3600s before being evicted

kubernetes auto-taints (added by controllers):
  node.kubernetes.io/not-ready:NoExecute
  node.kubernetes.io/unreachable:NoExecute
  node.kubernetes.io/memory-pressure:NoSchedule
  node.kubernetes.io/disk-pressure:NoSchedule
  node.kubernetes.io/pid-pressure:NoSchedule

________________________________________________________________________________________________________________
NODE AFFINITY & SELECTORS
________________________________________________________________________________________________________________

nodeSelector - simplest way to constrain pod to specific nodes
               match node labels (exact match only)

kubectl label nodes node1 disk=ssd                // add label to node
kubectl label nodes node1 gpu=nvidia

// pod with nodeSelector
spec:
  nodeSelector:
    disk: ssd                    // only schedule on nodes with disk=ssd label

Node Affinity - more expressive than nodeSelector, supports operators and preferences

// required (hard) - pod will NOT schedule if not satisfied
spec:
  affinity:
    nodeAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        nodeSelectorTerms:
          - matchExpressions:
              - key: kubernetes.io/os
                operator: In
                values: ["linux"]
              - key: disk
                operator: In
                values: ["ssd", "nvme"]

// preferred (soft) - scheduler tries but falls back to any node
spec:
  affinity:
    nodeAffinity:
      preferredDuringSchedulingIgnoredDuringExecution:
        - weight: 80                   // higher weight = stronger preference (1-100)
          preference:
            matchExpressions:
              - key: zone
                operator: In
                values: ["us-east-1a"]
        - weight: 20
          preference:
            matchExpressions:
              - key: disk
                operator: In
                values: ["ssd"]

operators: In | NotIn | Exists | DoesNotExist | Gt | Lt

Pod Affinity / Anti-Affinity - schedule pods NEAR or AWAY from other pods
  use for: colocate frontend with backend, spread replicas across zones

// pod anti-affinity - spread pods across nodes (HA pattern)
spec:
  affinity:
    podAntiAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - labelSelector:
            matchExpressions:
              - key: app
                operator: In
                values: ["my-app"]
          topologyKey: kubernetes.io/hostname    // no two pods on the same node

// pod affinity - colocate app and cache
spec:
  affinity:
    podAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - labelSelector:
            matchLabels:
              app: redis
          topologyKey: kubernetes.io/hostname    // run on same node as redis pod

________________________________________________________________________________________________________________
TOPOLOGY SPREAD CONSTRAINTS
________________________________________________________________________________________________________________

TopologySpreadConstraints - spread pods evenly across failure domains (zones, nodes, racks)
                            more powerful than pod anti-affinity for spreading

// spread evenly across zones
spec:
  topologySpreadConstraints:
    - maxSkew: 1                         // max allowed difference in pod count between zones
      topologyKey: topology.kubernetes.io/zone  // spread across zones
      whenUnsatisfiable: DoNotSchedule  // DoNotSchedule | ScheduleAnyway
      labelSelector:
        matchLabels:
          app: my-app
    - maxSkew: 1
      topologyKey: kubernetes.io/hostname  // also spread across nodes
      whenUnsatisfiable: ScheduleAnyway    // soft constraint for node spreading
      labelSelector:
        matchLabels:
          app: my-app

// if zone1 has 2 pods and zone2 has 1 pod: skew = 2-1 = 1 (OK, maxSkew=1)
// if zone1 has 3 pods and zone2 has 1 pod: skew = 3-1 = 2 (FAIL, violates maxSkew=1)

________________________________________________________________________________________________________________
RBAC - ROLE-BASED ACCESS CONTROL
________________________________________________________________________________________________________________

RBAC - controls who can do what to which resources in Kubernetes
       enabled by default in all modern clusters

four resource types:
  Role            - permissions within ONE namespace
  ClusterRole     - permissions across ENTIRE cluster (or for non-namespaced resources)
  RoleBinding     - assigns a Role to subjects within ONE namespace
  ClusterRoleBinding - assigns a ClusterRole cluster-wide

subjects (who gets the permissions):
  User            - human user (authenticated via cert, token, OIDC)
  Group           - group of users
  ServiceAccount  - identity for pods/processes

verbs (what actions are allowed):
  get | list | watch | create | update | patch | delete | deletecollection | impersonate
  * = all verbs

// Role - namespaced permissions
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: pod-reader
  namespace: my-namespace
rules:
  - apiGroups: [""]              // "" = core API group (pods, services, configmaps)
    resources: ["pods", "pods/log", "pods/exec"]
    verbs: ["get", "list", "watch"]
  - apiGroups: ["apps"]
    resources: ["deployments", "replicasets"]
    verbs: ["get", "list", "watch", "create", "update", "patch"]
  - apiGroups: ["batch"]
    resources: ["jobs", "cronjobs"]
    verbs: ["get", "list", "create", "delete"]

// ClusterRole - cluster-wide permissions
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: node-viewer
rules:
  - apiGroups: [""]
    resources: ["nodes"]
    verbs: ["get", "list", "watch"]
  - apiGroups: [""]
    resources: ["namespaces"]
    verbs: ["get", "list"]

// RoleBinding - assign role to a user in a namespace
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: pod-reader-binding
  namespace: my-namespace
subjects:
  - kind: User
    name: john                    // must match the username in kubeconfig
    apiGroup: rbac.authorization.k8s.io
  - kind: Group
    name: developers
    apiGroup: rbac.authorization.k8s.io
  - kind: ServiceAccount
    name: my-service-account
    namespace: my-namespace
roleRef:
  kind: Role                      // Role or ClusterRole
  name: pod-reader
  apiGroup: rbac.authorization.k8s.io

// ClusterRoleBinding - assign role cluster-wide
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRoleBinding
metadata:
  name: cluster-admin-binding
subjects:
  - kind: User
    name: admin-user
    apiGroup: rbac.authorization.k8s.io
roleRef:
  kind: ClusterRole
  name: cluster-admin             // built-in ClusterRole
  apiGroup: rbac.authorization.k8s.io

built-in ClusterRoles:
  cluster-admin  - full access to everything (use sparingly)
  admin          - full access within a namespace
  edit           - read/write most resources but not roles
  view           - read-only access to most resources

kubectl get roles -n my-namespace
kubectl get clusterroles
kubectl get rolebindings -n my-namespace
kubectl describe rolebinding my-binding
kubectl auth can-i get pods --as=john -n my-namespace         // check if user has permission
kubectl auth can-i list secrets --as=john -n my-namespace

RBAC best practices:
  - least privilege: only grant what is needed
  - use RoleBindings instead of ClusterRoleBindings where possible
  - never give users access to system:masters group
  - avoid binding cluster-admin to users or service accounts
  - use separate service accounts per application
  - set automountServiceAccountToken: false when pod doesn't need API access
  - avoid giving list/watch on Secrets (exposes all secret values)

________________________________________________________________________________________________________________
SERVICE ACCOUNTS
________________________________________________________________________________________________________________

ServiceAccount - an identity for Pods to authenticate to the Kubernetes API server
                 every pod gets a service account token mounted automatically
                 default: pod uses the "default" service account in its namespace
                 best practice: create a dedicated service account per application

token is mounted at: /var/run/secrets/kubernetes.io/serviceaccount/token

// create service account
apiVersion: v1
kind: ServiceAccount
metadata:
  name: my-service-account
  namespace: my-namespace
automountServiceAccountToken: false   // disable auto-mount if pod doesn't need API access

// assign service account to a pod
spec:
  serviceAccountName: my-service-account
  automountServiceAccountToken: true   // override SA setting for this specific pod
  containers:
    - name: app
      image: my-app

// full workflow: service account + role + rolebinding
// 1. create service account
kubectl create serviceaccount my-app-sa -n my-namespace

// 2. create role with needed permissions
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: my-app-role
  namespace: my-namespace
rules:
  - apiGroups: [""]
    resources: ["configmaps", "secrets"]
    verbs: ["get", "list"]

// 3. bind role to service account
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: my-app-binding
  namespace: my-namespace
subjects:
  - kind: ServiceAccount
    name: my-app-sa
    namespace: my-namespace
roleRef:
  kind: Role
  name: my-app-role
  apiGroup: rbac.authorization.k8s.io

// 4. use in deployment
spec:
  template:
    spec:
      serviceAccountName: my-app-sa
      containers:
        - name: app
          image: my-app

kubectl get serviceaccounts
kubectl get sa
kubectl describe sa my-service-account

________________________________________________________________________________________________________________
SECURITY CONTEXT
________________________________________________________________________________________________________________

SecurityContext - security settings at pod or container level
                  pod-level settings apply to all containers, container-level override pod-level

// pod-level security context
spec:
  securityContext:
    runAsUser: 1000               // UID to run containers as
    runAsGroup: 3000              // GID
    runAsNonRoot: true            // fail if container tries to run as root
    fsGroup: 2000                 // group ownership for mounted volumes
    supplementalGroups: [4000]    // additional groups
    seccompProfile:
      type: RuntimeDefault        // use container runtime's default seccomp profile

// container-level security context
spec:
  containers:
    - name: app
      securityContext:
        runAsUser: 1001
        runAsNonRoot: true
        readOnlyRootFilesystem: true      // no writes to container filesystem
        allowPrivilegeEscalation: false   // cannot gain more privileges than parent process
        capabilities:
          drop: ["ALL"]                   // drop all Linux capabilities
          add: ["NET_BIND_SERVICE"]       // add only what's needed (bind to ports < 1024)

Pod Security Standards (applied per namespace):
  Privileged  - unrestricted (for system components like CNI plugins)
  Baseline    - prevents known privilege escalations, good default
  Restricted  - most hardened, enforces runAsNonRoot, drop all caps, readOnly filesystem

// apply pod security standard to a namespace via labels
kubectl label namespace my-namespace pod-security.kubernetes.io/enforce=baseline
kubectl label namespace my-namespace pod-security.kubernetes.io/enforce=restricted
kubectl label namespace my-namespace pod-security.kubernetes.io/warn=restricted
kubectl label namespace my-namespace pod-security.kubernetes.io/audit=restricted

________________________________________________________________________________________________________________
CUSTOM RESOURCE DEFINITIONS (CRD)
________________________________________________________________________________________________________________

CRD - extends the Kubernetes API with custom resource types
      once installed, custom resources behave like built-in ones
      managed by a Controller (together = Operator pattern)

use cases:
  cert-manager installs Certificate, ClusterIssuer CRDs
  Prometheus Operator installs ServiceMonitor, PrometheusRule CRDs
  Istio installs VirtualService, DestinationRule CRDs

// simple CRD definition
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
metadata:
  name: myapps.example.com
spec:
  group: example.com
  scope: Namespaced           // Namespaced | Cluster
  names:
    plural: myapps
    singular: myapp
    kind: MyApp
    shortNames: ["ma"]
  versions:
    - name: v1
      served: true
      storage: true
      schema:
        openAPIV3Schema:
          type: object
          properties:
            spec:
              type: object
              properties:
                replicas:
                  type: integer
                  minimum: 1
                  maximum: 10
                image:
                  type: string

// create a custom resource instance after CRD is installed
apiVersion: example.com/v1
kind: MyApp
metadata:
  name: my-app-instance
spec:
  replicas: 3
  image: nginx:latest

kubectl get myapps               // or: kubectl get ma
kubectl get crd                  // list all CRDs installed in cluster

________________________________________________________________________________________________________________
KUBECTL - USEFUL PATTERNS
________________________________________________________________________________________________________________

// generate YAML template without creating (dry-run)
kubectl create deployment my-app --image=nginx --replicas=3 --dry-run=client -o yaml > deployment.yaml
kubectl create service clusterip my-svc --tcp=80:8080 --dry-run=client -o yaml > service.yaml
kubectl create configmap my-config --from-literal=key=value --dry-run=client -o yaml

// apply multiple files at once
kubectl apply -f ./manifests/                    // apply all yaml files in directory
kubectl apply -f ./manifests/ --recursive        // apply recursively
kubectl apply -f file1.yaml -f file2.yaml

// jsonpath - extract specific fields
kubectl get pods -o jsonpath='{.items[*].metadata.name}'         // all pod names
kubectl get pod my-pod -o jsonpath='{.status.podIP}'             // pod IP
kubectl get nodes -o jsonpath='{.items[*].status.addresses[0].address}'  // node IPs

// custom columns output
kubectl get pods -o custom-columns=NAME:.metadata.name,STATUS:.status.phase,NODE:.spec.nodeName

// watch resources for changes
kubectl get pods -w
kubectl get pods --watch

// resource with specific label
kubectl get all -l app=my-app -n my-namespace

// debug a crashed pod (check previous container logs)
kubectl logs my-pod --previous
kubectl describe pod my-pod    // look at Events section at the bottom

// force restart deployment (triggers rolling update)
kubectl rollout restart deployment/my-deployment

// patch a resource inline
kubectl patch deployment my-app -p '{"spec":{"replicas":5}}'

// set resource limits on existing deployment
kubectl set resources deployment my-app --limits=cpu=200m,memory=256Mi --requests=cpu=100m,memory=128Mi

// node management
kubectl cordon node1            // mark node unschedulable (no new pods)
kubectl drain node1 --ignore-daemonsets --delete-emptydir-data  // evict all pods
kubectl uncordon node1          // make node schedulable again

// view cluster events (sorted by time)
kubectl get events --sort-by='.lastTimestamp' -n my-namespace
kubectl get events -A --sort-by='.lastTimestamp'   // all namespaces

// check RBAC permissions
kubectl auth can-i list pods                      // as current user
kubectl auth can-i list pods --as=jane            // as another user
kubectl auth can-i list pods --as=system:serviceaccount:default:my-sa  // as service account

________________________________________________________________________________________________________________
DEBUGGING COMMON FAILURES
________________________________________________________________________________________________________________

Pod stuck in Pending:
  kubectl describe pod my-pod     // look at Events section
  causes:
    - insufficient CPU/memory: "0/3 nodes are available: Insufficient cpu"
    - node affinity/selector mismatch: "0/3 nodes are available: node(s) didn't match node selector"
    - taint not tolerated: "0/3 nodes are available: had taint ... that the pod didn't tolerate"
    - PVC not bound: "persistentvolumeclaim is not bound"

Pod in CrashLoopBackOff:
  kubectl logs my-pod --previous    // logs from PREVIOUS crashed container
  kubectl describe pod my-pod
  causes: app error on startup, missing env vars, wrong command, missing files

Pod in ImagePullBackOff:
  causes: image name/tag typo, private registry without imagePullSecrets, registry down
  fix: kubectl describe pod my-pod → check Events for exact error

Service not reachable:
  kubectl get endpoints my-service  // if EMPTY, selector doesn't match any pods
  kubectl get pods --show-labels    // verify pod labels match service selector
  kubectl exec -it test-pod -- curl http://my-service  // test from inside cluster

OOMKilled:
  kubectl describe pod my-pod → "Reason: OOMKilled"
  fix: increase memory limits in pod spec

Node NotReady:
  kubectl describe node my-node     // check Conditions section
  causes: kubelet crashed, disk full, network issue, out of memory
  kubectl get events --field-selector involvedObject.name=my-node

Init:CrashLoopBackOff:
  kubectl logs my-pod -c <init-container-name>

________________________________________________________________________________________________________________
PRODUCTION DEPLOYMENT CHECKLIST
________________________________________________________________________________________________________________

1. Deployment
   - replicas: at least 2 (prefer 3) for high availability
   - rolling update strategy with maxUnavailable: 0
   - resource requests AND limits set on all containers
   - liveness and readiness probes configured
   - image with specific tag (never :latest in production)

2. Service
   - ClusterIP for internal access
   - LoadBalancer or Ingress for external access
   - named ports for clarity

3. Autoscaling
   - HorizontalPodAutoscaler set with min/max replicas
   - PodDisruptionBudget to protect availability

4. Security
   - dedicated ServiceAccount (not default)
   - automountServiceAccountToken: false if API not needed
   - RBAC Role + RoleBinding for least-privilege
   - Non-root user in securityContext
   - readOnlyRootFilesystem: true
   - allowPrivilegeEscalation: false
   - capabilities: drop [ALL]

5. Configuration
   - ConfigMaps for non-sensitive config (not hardcoded in image)
   - Secrets for passwords, tokens, keys (with Encryption at Rest enabled)
   - Immutable for config/secrets that shouldn't change

6. Storage
   - PVCs with appropriate StorageClass
   - Set volumeClaimTemplates in StatefulSet (not shared PVC)

7. Networking
   - NetworkPolicy default-deny + explicit allow rules
   - Ingress with TLS for HTTPS

8. Namespace hygiene
   - LimitRange to set default resource limits
   - ResourceQuota to cap namespace consumption
   - Pod Security Standard label on namespace

// complete production deployment manifest
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
  namespace: production
  labels:
    app: my-app
    version: v1.2.3
spec:
  replicas: 3
  selector:
    matchLabels:
      app: my-app
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: my-app
        version: v1.2.3
    spec:
      serviceAccountName: my-app-sa
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        fsGroup: 2000
      containers:
        - name: app
          image: my-registry/my-app:1.2.3
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 8080
              name: http
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 256Mi
          envFrom:
            - configMapRef:
                name: my-app-config
          env:
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: my-app-secret
                  key: db-password
          securityContext:
            readOnlyRootFilesystem: true
            allowPrivilegeEscalation: false
            capabilities:
              drop: ["ALL"]
          livenessProbe:
            httpGet:
              path: /health
              port: 8080
            initialDelaySeconds: 30
            periodSeconds: 10
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: /ready
              port: 8080
            initialDelaySeconds: 5
            periodSeconds: 5
          volumeMounts:
            - name: tmp
              mountPath: /tmp            // readOnlyRootFilesystem requires a writable tmp
            - name: config
              mountPath: /etc/config
              readOnly: true
      volumes:
        - name: tmp
          emptyDir: {}
        - name: config
          configMap:
            name: my-app-config
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels:
              app: my-app
