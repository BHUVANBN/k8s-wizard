import { describe, it, expect } from 'vitest';
import { SchemaResolver } from '../src/schema/resolver.js';

const META = { $ref: '#/definitions/io.k8s.apimachinery.pkg.apis.meta.v1.ObjectMeta' };
const gvk = (group: string, version: string, kind: string) => ({ 'x-kubernetes-group-version-kind': [{ group, version, kind }] });

const mockSchema = {
  definitions: {
    'io.k8s.apimachinery.pkg.apis.meta.v1.ObjectMeta': { properties: { name: { type: 'string' } } },
    'io.k8s.api.apps.v1.Deployment': { ...gvk('apps', 'v1', 'Deployment'), properties: { metadata: META, apiVersion: { type: 'string' } } },
    'io.k8s.api.apps.v1.DeploymentList': { ...gvk('apps', 'v1', 'DeploymentList'), properties: { metadata: { $ref: '#/x' } } },
    'io.k8s.api.core.v1.Pod': { ...gvk('', 'v1', 'Pod'), properties: { metadata: META } },
    'io.k8s.api.core.v1.Event': { ...gvk('', 'v1', 'Event'), properties: { metadata: META } },
    'io.k8s.api.events.v1.Event': { ...gvk('events.k8s.io', 'v1', 'Event'), properties: { metadata: META } },
    'io.k8s.api.autoscaling.v1.HorizontalPodAutoscaler': { ...gvk('autoscaling', 'v1', 'HorizontalPodAutoscaler'), properties: { metadata: META } },
    'io.k8s.api.autoscaling.v2.HorizontalPodAutoscaler': { ...gvk('autoscaling', 'v2', 'HorizontalPodAutoscaler'), properties: { metadata: META } },
    'io.k8s.apimachinery.pkg.apis.meta.v1.WatchEvent': {
      'x-kubernetes-group-version-kind': [
        { group: '', version: 'v1', kind: 'WatchEvent' },
        { group: 'apps', version: 'v1', kind: 'WatchEvent' }
      ],
      properties: {}
    }
  },
  paths: {}
};

describe('SchemaResolver', () => {
  const resolver = new SchemaResolver(mockSchema as any);

  it('finds resource definitions by exact group/version', () => {
    expect(resolver.findResourceDefinition('Deployment', 'apps/v1')).toBe('io.k8s.api.apps.v1.Deployment');
    expect(resolver.findResourceDefinition('Pod', 'v1')).toBe('io.k8s.api.core.v1.Pod');
    expect(resolver.findResourceDefinition('Event', 'v1')).toBe('io.k8s.api.core.v1.Event');
    expect(resolver.findResourceDefinition('Event', 'events.k8s.io/v1')).toBe('io.k8s.api.events.v1.Event');
    expect(resolver.findResourceDefinition('Deployment', 'v1')).toBeUndefined();
  });

  it('resolves references', () => {
    const def = resolver.resolve('#/definitions/io.k8s.api.apps.v1.Deployment');
    expect(def.properties.apiVersion.type).toBe('string');
    expect(() => resolver.resolve('#/definitions/nope')).toThrow();
  });

  it('lists only manifest resources and marks the preferred version', () => {
    const all = resolver.getAllResourceTypes();
    expect(all.map((r) => r.kind)).not.toContain('DeploymentList');
    expect(all.map((r) => r.kind)).not.toContain('WatchEvent');
    const hpa = all.filter((r) => r.kind === 'HorizontalPodAutoscaler');
    expect(hpa.find((r) => r.preferred)?.apiVersion).toBe('autoscaling/v2');
    expect(all.find((r) => r.kind === 'Event' && r.preferred)?.apiVersion).toBe('v1');
  });

  it('finds resources by name in several forms', () => {
    expect(resolver.findResourceByName('deployment')).toBe('io.k8s.api.apps.v1.Deployment');
    expect(resolver.findResourceByName('io.k8s.api.core.v1.Pod')).toBe('io.k8s.api.core.v1.Pod');
    expect(resolver.findResourceByName('HorizontalPodAutoscaler@autoscaling/v1')).toBe('io.k8s.api.autoscaling.v1.HorizontalPodAutoscaler');
    expect(resolver.findResourceByName('Nope')).toBeUndefined();
  });
});
