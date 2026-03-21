# k8s-wizard

**An interactive CLI tool to generate complete Kubernetes YAML files guided by official schemas.**

`k8s-wizard` is a developer-friendly CLI that eliminates the need to memorize Kubernetes YAML syntax. By using the official Kubernetes OpenAPI specification, it provides an interactive prompt flow for every field of every resource type.

## Features

- **Schema-Driven**: Accuracy guaranteed by official Kubernetes OpenAPI specs.
- **Interactive Learning**: Built-in TUI curriculum for all K8s concepts.
- **Visual Builder**: Live-preview TUI for hierarchical YAML editing.
- **Workload Stacks**: Quickly generate linked Deployment + Service pairs.
- **Zero Config**: No Kubernetes cluster connection required—fully local.

## Installation

```bash
npm install -g k8s-wizard
```

## Usage

### Standard Generation
```bash
# Generate any K8s resource (Pod, Service, Ingress, etc.)
k8s-wizard generate
```

### Quick Workload Stack
```bash
# Create a linked Deployment + Service in one flow
k8s-wizard stack
```

### Interactive Learning
```bash
# Launch the K8s TUI curriculum
k8s-wizard learn
```

## Development

1. **Clone the repo**
2. **Install dependencies**: `npm install`
3. **Fetch Kubernetes schema**: `npm run fetch-schema`
4. **Run in dev mode**: `npm run dev -- generate`
5. **Run tests**: `npm test`

## Project Structure

- `src/schema`: Logic for loading and resolving Kubernetes OpenAPI definitions.
- `src/prompts`: Recursive prompt engine using `@inquirer/prompts`.
- `src/builder`: Logic to convert answers into clean, sorted YAML.
- `src/output`: Terminal preview and file writing.

License: MIT
