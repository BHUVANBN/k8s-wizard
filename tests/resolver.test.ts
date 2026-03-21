import { describe, it, expect } from 'vitest';
import { SchemaResolver } from '../src/schema/resolver.js';

describe('SchemaResolver', () => {
  const mockSchema = {
    definitions: {
      'io.k8s.api.apps.v1.Deployment': {
        'x-kubernetes-group-version-kind': [
          {
            group: 'apps',
            kind: 'Deployment',
            version: 'v1'
          }
        ],
        properties: {
          apiVersion: { type: 'string' },
          kind: { type: 'string' }
        }
      },
      'io.k8s.api.core.v1.Pod': {
        'x-kubernetes-group-version-kind': [
          {
            group: '',
            kind: 'Pod',
            version: 'v1'
          }
        ]
      }
    },
    paths: {}
  };

  it('should find resource definitions', () => {
    const resolver = new SchemaResolver(mockSchema as any);
    expect(resolver.findResourceDefinition('Deployment', 'apps/v1')).toBe('io.k8s.api.apps.v1.Deployment');
    expect(resolver.findResourceDefinition('Pod', 'v1')).toBe('io.k8s.api.core.v1.Pod');
  });

  it('should resolve references', () => {
    const resolver = new SchemaResolver(mockSchema as any);
    const def = resolver.resolve('#/definitions/io.k8s.api.apps.v1.Deployment');
    expect(def.properties.apiVersion.type).toBe('string');
  });
});
