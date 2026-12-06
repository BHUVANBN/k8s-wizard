import { describe, it, expect } from 'vitest';
import { loadSchema } from '../../src/schema/loader.js';
import { SchemaResolver } from '../../src/schema/resolver.js';
import { CURRICULUM } from '../../src/learn/curriculum.js';
import { hasSchema } from '../helpers.js';

describe.skipIf(!hasSchema)('Schema integrity (real Kubernetes schema)', () => {
  const getResolver = async () => new SchemaResolver(await loadSchema({ autoDownload: false }));

  it('loads core definitions', async () => {
    const resolver = await getResolver();
    const podDef = resolver.getDefinition('io.k8s.api.core.v1.Pod');
    expect(podDef['x-kubernetes-group-version-kind'][0].kind).toBe('Pod');
    expect(podDef.properties.metadata.$ref).toBeDefined();
  });

  it('resolves deeply nested refs', async () => {
    const resolver = await getResolver();
    const deploymentDef = resolver.getDefinition('io.k8s.api.apps.v1.Deployment');
    const spec = resolver.resolve(deploymentDef.properties.spec.$ref);
    const template = resolver.resolve(spec.properties.template.$ref);
    const podSpec = resolver.resolve(template.properties.spec.$ref);
    expect(podSpec.properties.containers.type).toBe('array');
  });

  it('finds definitions by exact kind + apiVersion', async () => {
    const resolver = await getResolver();
    expect(resolver.findResourceDefinition('Pod', 'v1')).toBe('io.k8s.api.core.v1.Pod');
    expect(resolver.findResourceDefinition('Deployment', 'apps/v1')).toBe('io.k8s.api.apps.v1.Deployment');
    expect(resolver.findResourceDefinition('Event', 'v1')).toBe('io.k8s.api.core.v1.Event');
    // A group must match exactly: CronJob is not a core/v1 resource.
    expect(resolver.findResourceDefinition('CronJob', 'v1')).toBeUndefined();
  });

  it('finds resources by kind alone, preferring the stable version', async () => {
    const resolver = await getResolver();
    expect(resolver.findResourceByName('cronjob')).toBe('io.k8s.api.batch.v1.CronJob');
    expect(resolver.findResourceByName('Ingress')).toBe('io.k8s.api.networking.v1.Ingress');
    expect(resolver.findResourceByName('HorizontalPodAutoscaler')).toBe('io.k8s.api.autoscaling.v2.HorizontalPodAutoscaler');
    expect(resolver.findResourceByName('HorizontalPodAutoscaler@autoscaling/v1')).toBe('io.k8s.api.autoscaling.v1.HorizontalPodAutoscaler');
    expect(resolver.findResourceByName('Gateway')).toBeUndefined();
  });

  it('lists only real manifest resources (no *List, WatchEvent, DeleteOptions, Status)', async () => {
    const resolver = await getResolver();
    const kinds = resolver.getAllResourceTypes().map((r) => r.kind);
    expect(kinds).toContain('Deployment');
    expect(kinds.some((k) => k.endsWith('List'))).toBe(false);
    for (const k of ['WatchEvent', 'DeleteOptions', 'Status', 'APIGroup', 'Scale', 'Eviction']) {
      expect(kinds).not.toContain(k);
    }
  });

  it('every "Generate" link in the curriculum points at a real resource', async () => {
    const resolver = await getResolver();
    for (const topic of Object.values(CURRICULUM.topics)) {
      if (topic.generateLink) {
        expect(resolver.findResourceByName(topic.generateLink), `${topic.id} -> ${topic.generateLink}`).toBeDefined();
      }
    }
  });
});
