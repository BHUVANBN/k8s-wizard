import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { buildStack } from '../../src/commands/stack.js';
import { YamlBuilder } from '../../src/builder/yaml-builder.js';

const base = {
  name: 'shop',
  image: 'nginx:1.27',
  containerPort: 8080,
  replicas: 2,
  serviceType: 'ClusterIP' as const,
  servicePort: 80
};

describe('Stack generation', () => {
  it('wires the Service selector to the Deployment pods', () => {
    const [dep, svc] = buildStack(base);
    expect(dep.spec.selector.matchLabels).toEqual(dep.spec.template.metadata.labels);
    expect(svc.spec.selector).toEqual(dep.spec.template.metadata.labels);
    // targetPort refers to the named container port, so the two can never drift apart.
    const containerPort = dep.spec.template.spec.containers[0].ports[0];
    expect(svc.spec.ports[0].targetPort).toBe(containerPort.name);
    expect(containerPort.containerPort).toBe(8080);
    expect(svc.spec.ports[0].port).toBe(80);
  });

  it('adds namespace, resources, probes and an Ingress when requested', () => {
    const docs = buildStack({
      ...base,
      namespace: 'prod',
      resources: { cpuRequest: '100m', memoryRequest: '128Mi', memoryLimit: '256Mi' },
      httpProbePath: '/healthz',
      ingress: { host: 'shop.example.com', path: '/', ingressClassName: 'nginx', tlsSecretName: 'shop-tls' }
    });
    expect(docs).toHaveLength(3);
    for (const d of docs) expect(d.metadata.namespace).toBe('prod');
    const c = docs[0].spec.template.spec.containers[0];
    expect(c.resources.limits).toEqual({ memory: '256Mi' });
    expect(c.readinessProbe.httpGet).toEqual({ path: '/healthz', port: 'http' });
    const ing = docs[2];
    expect(ing.spec.rules[0].http.paths[0].backend.service).toEqual({ name: 'shop', port: { number: 80 } });
    expect(ing.spec.tls[0].secretName).toBe('shop-tls');
  });

  it('can create the namespace it deploys into, first in the file', () => {
    const out = YamlBuilder.build(buildStack({ ...base, namespace: 'prod', createNamespace: true }));
    const docs = yaml.loadAll(out) as any[];
    expect(docs.map((d) => d.kind)).toEqual(['Namespace', 'Deployment', 'Service']);
    expect(docs[0].metadata).toEqual({ name: 'prod' });
  });

  it('renders as a valid multi-document YAML stream', () => {
    const out = YamlBuilder.build(buildStack(base));
    const docs = yaml.loadAll(out) as any[];
    expect(docs.map((d) => d.kind)).toEqual(['Deployment', 'Service']);
  });
});
