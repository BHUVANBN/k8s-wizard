import { describe, it, expect } from 'vitest';
import { YamlBuilder } from '../../src/builder/yaml-builder.js';

describe('Stack Generation Integrity Tests', () => {
  it('should build a linked Deployment and Service stack', () => {
    const name = 'test-stack';
    const deployment = {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: { name, labels: { app: name } },
      spec: {
        selector: { matchLabels: { app: name } },
        template: {
          metadata: { labels: { app: name } },
          spec: { containers: [{ name: 'main', image: 'nginx', ports: [{ containerPort: 80 }] }] }
        }
      }
    };
    const service = {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: { name, labels: { app: name } },
      spec: {
        type: 'ClusterIP',
        selector: { app: name },
        ports: [{ port: 80, targetPort: 80, protocol: 'TCP' }]
      }
    };

    const depYaml = YamlBuilder.build(deployment);
    const svcYaml = YamlBuilder.build(service);
    const combined = `${depYaml}\n---\n${svcYaml}`;

    expect(combined).toContain('kind: Deployment');
    expect(combined).toContain('kind: Service');
    expect(combined).toContain('---\n');
    expect(combined).toContain('app: test-stack');
  });
});
