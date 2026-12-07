# k8s-wizard

**Generate valid Kubernetes YAML interactively, and learn Kubernetes in your terminal.**

`k8s-wizard` walks you through any built-in Kubernetes resource field by field, using the official
Kubernetes OpenAPI schema, so you don't have to remember YAML structure. It also includes a terminal
curriculum that covers Kubernetes from the architecture to production patterns, with a shortcut from any topic
into the generator.

## Features

- **Schema-driven**: every field, type, enum and required flag comes from the official Kubernetes OpenAPI spec.
- **Asks only what matters**: required fields and common fields are asked by default. Everything else
  is one checklist per object away. Read-only fields such as `status` are never asked.
- **Smart defaults**: labels, `selector.matchLabels` and Pod template labels default to the same values, so
  your Deployment's selector always matches its Pods. Container names default to the resource name.
- **Correct types**: maps (`labels`, `data`, `resources.limits`) are entered as `key=value, key2=value2`.
  `targetPort: 8080` stays a number and `targetPort: http` a named port. Secret `data` is base64-encoded for you, and `key=@file` (or `@file` for certificate fields) reads the value from a file.
  Quantities (`500m`, `128Mi`) and label syntax are validated as you type.
- **Knows what the API server will reject**: Jobs are asked for `restartPolicy` (Never/OnFailure), Services
  must get a port (or an `externalName`), PVCs a size, Ingress paths must start with `/`, CronJob schedules
  are checked. Fixed choices (Service `type`, `imagePullPolicy`, `pathType`, …) are pick lists.
- **Checks its own output**: every generated manifest is validated before you save it, and
  `k8s-wizard validate` checks any YAML file offline.
- **Visual builder**: a split-screen editor with live YAML preview for final edits (edit, add, delete, undo).
- **Workload stacks**: a Deployment + Service (+ optional Namespace, Ingress, resources and probes) wired together in one short flow.
- **Learn mode**: 19 chapters and 59 topics in a navigable terminal UI with YAML examples.
- **No cluster needed**: runs fully locally. The schema (~4 MB) downloads automatically the first time you use it.

## Installation

Requires Node.js 20 or newer.

```bash
npm install -g k8s-wizard
```

## Usage

```bash
k8s-wizard generate                 # pick any resource from a searchable list
k8s-wizard generate deployment      # jump straight to a kind (case-insensitive)
k8s-wizard generate "HorizontalPodAutoscaler@autoscaling/v2"   # a specific apiVersion
k8s-wizard generate ingress -o ingress.yaml                     # write without asking for a filename

k8s-wizard stack                    # Deployment + Service (+ Ingress) in one flow

k8s-wizard learn                    # open the curriculum
k8s-wizard learn --topic probes     # open a topic by id or title
k8s-wizard learn --list             # list all topics and ids

k8s-wizard validate app.yaml more.yaml   # check files offline against the schema

k8s-wizard fetch-schema             # update the schema to the newest released Kubernetes
k8s-wizard fetch-schema -k 1.31     # use the schema of a specific Kubernetes version
k8s-wizard doctor                   # show which schema is used and check the setup
```

### Validating manifests

`k8s-wizard validate <files...>` runs offline. It checks for unknown fields (typos), missing required
fields, wrong types (e.g. `replicas: "3"`), invalid choices (`restartPolicy: Sometimes`), invalid quantities
(`128MB`), selectors that don't match pod labels, and the server rules listed above. It exits with status 1
on problems, so it can run in CI.

It cannot see your cluster's admission policies or cross-field rules of every resource, so for the final word use
`kubectl apply --dry-run=server -f <file>` against your cluster.

### Generator controls

| Prompt | What to do |
| --- | --- |
| Text / number | Type a value, or press **Enter** to skip an optional field. `*` marks required fields. |
| Map (labels, data, limits…) | `key=value, key2=value2`. A suggested value in parentheses is used when you press **Enter**. |
| List of values (command, args…) | One value per line. Press **Enter** on an empty line to finish. |
| "Configure more optional fields of …" | **Space** to tick fields, **Enter** to continue (no ticks = skip). |
| Anywhere | **Ctrl+C** cancels without writing anything. |

### Visual builder keys

`↑/↓` move · `Enter` edit value · `a` add field (dots create nesting: `resources.limits.cpu`) · `d` delete ·
`u` undo · `s` save · `q`/`Esc` cancel the edits made in the builder

New values are read as YAML (`3`, `true`, `[a, b]`, `{}`). Quote a value to force a string (`"8080"`).

### Learn keys

`↑/↓` move · `→`/`Enter` expand · `←` collapse / go to parent · `PgUp/PgDn` (or `p`/`n`) scroll the topic ·
`G` generate the resource the topic is about · `q` quit

## Where the schema comes from

The schema is the Kubernetes OpenAPI spec from `github.com/kubernetes/kubernetes`. It is looked up in this order:

1. `$K8S_WIZARD_SCHEMA`, if set (a path to a `swagger.json`; when set, it is the only location used)
2. `schema/k8s-swagger.json` inside the package (used in a source checkout)
3. the user cache: `~/.cache/k8s-wizard/` (Linux), `~/Library/Caches/k8s-wizard/` (macOS), `%LOCALAPPDATA%\k8s-wizard\` (Windows)

When none is found, it is downloaded into the user cache automatically. For offline machines, copy a
`swagger.json` there or point `K8S_WIZARD_SCHEMA` at it.

Only built-in resources are covered. Add-ons that install CustomResourceDefinitions (Gateway API,
cert-manager, Prometheus Operator, …) are not part of the core schema.

## Development

```bash
git clone <repo> && cd k8s-wizard
npm install
npm run fetch-schema          # downloads the schema into ./schema (optional: -- 1.31)
npm run dev -- generate       # run from source
npm test                      # unit + integration tests (schema-based tests skip if no schema)
scripts/cluster-check.sh      # server-side check in a throwaway kind cluster (needs docker, kind, kubectl)
npm run typecheck             # type-check sources and tests
npm run build                 # compile to dist/
```

The repo has an `.npmrc` with `legacy-peer-deps=true`, because npm 10.x crashes while resolving vitest's optional
peer dependencies ("Cannot read properties of null (reading 'edgesOut')"). This affects development installs only.

### Project structure

| Path | Purpose |
| --- | --- |
| `src/index.ts` | CLI entry point (commander), central error handling |
| `src/commands/` | `generate`, `stack`, `learn` command flows |
| `src/schema/` | Schema download/loading, `$ref` resolution, resource lookup, field classification |
| `src/prompts/` | Resource picker and the recursive, schema-driven prompt engine |
| `src/builder/` | YAML output (key ordering, multi-document) and the visual builder TUI |
| `src/learn/` | Curriculum content and the learn TUI |
| `src/utils/` | Terminal/TUI helpers (ANSI-aware layout, raw-mode key loop) and validators |
| `src/schema/enums.ts` | Allowed values for well-known fields (the Kubernetes spec only has them in prose) |
| `src/prompts/rules.ts` | Server-side rules that decide which questions are required |
| `src/schema/validator.ts` | Offline manifest validation (structure + server rules) |
| `tests/` | Vitest suites. `all-resources.test.ts` drives the generator through every built-in kind with a simulated user and validates the output |

### Tests

- `all-resources.test.ts` runs every built-in resource kind through the generator with minimal answers, and 22
  common kinds with every optional field near the top filled in. Each result must pass the validator.
- `scripts/cluster-check.sh` writes sample manifests for the common kinds and a full stack, creates a throwaway
  [kind](https://kind.sigs.k8s.io) cluster, runs `kubectl apply --dry-run=server --validate=strict` on each file,
  and deletes the cluster again (`KEEP_CLUSTER=1` keeps it). `ALL=1` checks every resource kind; kinds whose
  alpha/beta API is not enabled in the cluster are reported as `skip`. You can also pass your own files.
- API calls and system-created kinds (SubjectAccessReview, TokenReview, PodCertificateRequest, ...) are not offered:
  asking for one explains which `kubectl` command to use instead.

## License

MIT
