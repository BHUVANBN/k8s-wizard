import { input, confirm, select, number } from '@inquirer/prompts';
import chalk from 'chalk';
import { YamlBuilder } from '../builder/yaml-builder.js';
import { previewYaml } from '../output/preview.js';
import { writeYaml, writeYamlFile, safeFileStem } from '../output/writer.js';
import { Validators } from '../utils/validators.js';
import { requireInteractive } from '../utils/terminal.js';

export interface StackConfig {
  name: string;
  namespace?: string;
  /** Include a Namespace manifest for `namespace`. */
  createNamespace?: boolean;
  image: string;
  containerPort: number;
  replicas: number;
  serviceType: 'ClusterIP' | 'NodePort' | 'LoadBalancer';
  servicePort: number;
  resources?: { cpuRequest: string; memoryRequest: string; cpuLimit?: string; memoryLimit: string };
  httpProbePath?: string;
  ingress?: { host: string; path: string; ingressClassName?: string; tlsSecretName?: string };
}

/** Builds the manifests for a stack. Pure, so it can be unit-tested. */
export function buildStack(cfg: StackConfig): any[] {
  const labels = { app: cfg.name };
  const metadata = (extra: Record<string, any> = {}) => ({
    name: cfg.name,
    ...(cfg.namespace ? { namespace: cfg.namespace } : {}),
    labels: { ...labels },
    ...extra
  });

  const container: any = {
    name: cfg.name,
    image: cfg.image,
    ports: [{ name: 'http', containerPort: cfg.containerPort }]
  };
  if (cfg.resources) {
    container.resources = {
      requests: { cpu: cfg.resources.cpuRequest, memory: cfg.resources.memoryRequest },
      limits: {
        ...(cfg.resources.cpuLimit ? { cpu: cfg.resources.cpuLimit } : {}),
        memory: cfg.resources.memoryLimit
      }
    };
  }
  if (cfg.httpProbePath) {
    const probe = { httpGet: { path: cfg.httpProbePath, port: 'http' } };
    container.readinessProbe = { ...probe, periodSeconds: 10 };
    container.livenessProbe = { ...probe, initialDelaySeconds: 10, periodSeconds: 20 };
  }

  const docs: any[] = [
    {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: metadata(),
      spec: {
        replicas: cfg.replicas,
        selector: { matchLabels: { ...labels } },
        template: {
          metadata: { labels: { ...labels } },
          spec: { containers: [container] }
        }
      }
    },
    {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: metadata(),
      spec: {
        type: cfg.serviceType,
        selector: { ...labels },
        ports: [{ name: 'http', port: cfg.servicePort, targetPort: 'http', protocol: 'TCP' }]
      }
    }
  ];

  if (cfg.namespace && cfg.createNamespace) {
    docs.unshift({ apiVersion: 'v1', kind: 'Namespace', metadata: { name: cfg.namespace } });
  }

  if (cfg.ingress) {
    docs.push({
      apiVersion: 'networking.k8s.io/v1',
      kind: 'Ingress',
      metadata: metadata(),
      spec: {
        ...(cfg.ingress.ingressClassName ? { ingressClassName: cfg.ingress.ingressClassName } : {}),
        ...(cfg.ingress.tlsSecretName ? { tls: [{ hosts: [cfg.ingress.host], secretName: cfg.ingress.tlsSecretName }] } : {}),
        rules: [
          {
            host: cfg.ingress.host,
            http: {
              paths: [
                {
                  path: cfg.ingress.path,
                  pathType: 'Prefix',
                  backend: { service: { name: cfg.name, port: { number: cfg.servicePort } } }
                }
              ]
            }
          }
        ]
      }
    });
  }

  return docs;
}

const required = (v: string) => (v.trim() ? true : 'This field is required');
const optionalDnsLabel = (v: string) => (v.trim() ? Validators.dnsLabel(v.trim()) : true);
const quantity = (v: string) => Validators.quantity(v.trim());

export interface StackOptions {
  output?: string;
}

export async function stackAction(options: StackOptions = {}) {
  requireInteractive('The stack command');
  console.log(chalk.bold.cyan('\n🚀 Kubernetes Workload Stack Wizard'));
  console.log(chalk.gray('Generates a Deployment + Service (and optionally an Ingress) that are wired together.\n'));

  const name = (
    await input({ message: 'App name', default: 'web-app', validate: (v) => Validators.dnsLabel(v.trim()) })
  ).trim();
  const namespace = (await input({ message: 'Namespace (blank = current namespace)', validate: optionalDnsLabel })).trim();
  const image = (await input({ message: 'Container image', default: 'nginx:1.27', validate: required })).trim();
  const containerPort = (await number({
    message: 'Port the app listens on',
    default: 80,
    required: true,
    validate: (v) => Validators.port(v)
  }))!;
  const replicas = (await number({
    message: 'Replicas',
    default: 2,
    required: true,
    min: 0,
    validate: (v) => (v !== undefined && Number.isInteger(v) && v >= 0 ? true : 'Enter a whole number ≥ 0')
  }))!;

  const serviceType = await select({
    message: 'How should the Service be exposed?',
    choices: [
      { name: 'ClusterIP — inside the cluster only (default)', value: 'ClusterIP' as const },
      { name: 'NodePort — on a port of every node', value: 'NodePort' as const },
      { name: 'LoadBalancer — via a cloud load balancer', value: 'LoadBalancer' as const }
    ]
  });
  const servicePort = (await number({
    message: 'Service port',
    default: containerPort,
    required: true,
    validate: (v) => Validators.port(v)
  }))!;

  const cfg: StackConfig = { name, image, containerPort, replicas, serviceType, servicePort };
  if (namespace) {
    cfg.namespace = namespace;
    if (namespace !== 'default') {
      cfg.createNamespace = await confirm({ message: `Include a Namespace manifest that creates "${namespace}"?`, default: true });
    }
  }

  if (await confirm({ message: 'Set CPU/memory requests and limits? (recommended)', default: true })) {
    const cpuRequest = (await input({ message: 'CPU request', default: '100m', validate: quantity })).trim();
    const memoryRequest = (await input({ message: 'Memory request', default: '128Mi', validate: quantity })).trim();
    const cpuLimit = (await input({
      message: 'CPU limit (blank = none, avoids throttling)',
      validate: (v) => (v.trim() ? quantity(v) : true)
    })).trim();
    const memoryLimit = (await input({ message: 'Memory limit', default: '256Mi', validate: quantity })).trim();
    cfg.resources = { cpuRequest, memoryRequest, memoryLimit, ...(cpuLimit ? { cpuLimit } : {}) };
  }

  if (await confirm({ message: 'Add HTTP readiness/liveness probes?', default: false })) {
    cfg.httpProbePath = (await input({ message: 'Health check path', default: '/', validate: required })).trim();
  }

  if (await confirm({ message: 'Expose it over HTTP(S) with an Ingress?', default: false })) {
    const host = (await input({ message: 'Hostname', default: `${name}.example.com`, validate: (v) => Validators.dnsName(v.trim()) })).trim();
    const path = (await input({ message: 'Path', default: '/', validate: (v) => (v.startsWith('/') ? true : 'Path must start with /') })).trim();
    const ingressClassName = (await input({ message: 'IngressClass (blank = cluster default, e.g. nginx)' })).trim();
    const tlsSecretName = (await input({ message: 'TLS secret name (blank = no TLS)', validate: optionalDnsLabel })).trim();
    cfg.ingress = {
      host,
      path,
      ...(ingressClassName ? { ingressClassName } : {}),
      ...(tlsSecretName ? { tlsSecretName } : {})
    };
  }

  const combinedYaml = YamlBuilder.build(buildStack(cfg));
  previewYaml(combinedYaml);

  if (options.output) {
    const written = await writeYamlFile(combinedYaml, options.output);
    console.log(chalk.green(`\n✔ Written to ${written}`));
    return;
  }
  await writeYaml(combinedYaml, `${safeFileStem(name)}-stack.yaml`);
}
