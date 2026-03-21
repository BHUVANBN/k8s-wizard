import { describe, it, expect } from 'vitest';
import { YamlBuilder } from '../src/builder/yaml-builder.js';

describe('YamlBuilder', () => {
  it('should build a simple deployment YAML', () => {
    const data = {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      metadata: {
        name: 'test-app',
        namespace: 'default'
      },
      spec: {
        replicas: 3,
        template: {
          spec: {
            containers: [
              {
                name: 'nginx',
                image: 'nginx:latest'
              }
            ]
          }
        }
      }
    };

    const yaml = YamlBuilder.build(data);
    expect(yaml).toContain('apiVersion: apps/v1');
    expect(yaml).toContain('kind: Deployment');
    expect(yaml).toContain('name: test-app');
    expect(yaml).toContain('replicas: 3');
  });

  it('should sort keys correctly', () => {
    const data = {
      spec: {},
      kind: 'Pod',
      metadata: {},
      apiVersion: 'v1'
    };

    const yaml = YamlBuilder.build(data);
    const lines = yaml.split('\n');
    expect(lines[0]).toContain('apiVersion');
    expect(lines[1]).toContain('kind');
    expect(lines[2]).toContain('metadata');
    expect(lines[3]).toContain('spec');
  });
});
