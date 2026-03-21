import { describe, it, expect } from 'vitest';
import { YamlBuilder } from '../../src/builder/yaml-builder.js';
import yaml from 'js-yaml';

describe('YAML Integrity Tests', () => {
  it('should generate valid Pod YAML with multi-containers', () => {
    const podData = {
      apiVersion: 'v1',
      kind: 'Pod',
      metadata: { name: 'multi-pod' },
      spec: {
        containers: [
          { name: 'web', image: 'nginx:latest' },
          { name: 'db', image: 'postgres:latest' }
        ]
      }
    };
    const generated = YamlBuilder.build(podData);
    const parsed: any = yaml.load(generated);
    expect(parsed.apiVersion).toBe('v1');
    expect(parsed.kind).toBe('Pod');
    expect(parsed.spec.containers).toHaveLength(2);
    expect(generated).not.toContain('---\n');
  });

  it('should generate valid Service YAML', () => {
    const svcData = {
      apiVersion: 'v1',
      kind: 'Service',
      metadata: { name: 'my-svc' },
      spec: {
        selector: { app: 'test' },
        ports: [{ port: 80, targetPort: 8080 }]
      }
    };
    const generated = YamlBuilder.build(svcData);
    const parsed: any = yaml.load(generated);
    expect(parsed.spec.ports[0].port).toBe(80);
  });
});
