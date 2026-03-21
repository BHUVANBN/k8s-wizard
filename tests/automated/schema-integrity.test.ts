import { describe, it, expect } from 'vitest';
import { loadSchema } from '../../src/schema/loader.js';
import { SchemaResolver } from '../../src/schema/resolver.js';

describe('Schema Integrity Tests', () => {
  it('should load all definitions from the schema', async () => {
    const schemaData = await loadSchema();
    const resolver = new SchemaResolver(schemaData);
    const podDef = resolver.getDefinition('io.k8s.api.core.v1.Pod');
    expect(podDef['x-kubernetes-group-version-kind'][0].kind).toBe('Pod');
    expect(podDef.properties).toBeDefined();
    expect(podDef.properties.metadata.$ref).toBeDefined();
  });

  it('should correctly resolve deeply nested refs', async () => {
    const schemaData = await loadSchema();
    const resolver = new SchemaResolver(schemaData);
    const deploymentDef = resolver.getDefinition('io.k8s.api.apps.v1.Deployment');
    const spec = resolver.resolve(deploymentDef.properties.spec.$ref);
    expect(spec.properties.template.$ref).toBeDefined();
    const template = resolver.resolve(spec.properties.template.$ref);
    expect(template.properties.spec.$ref).toBeDefined();
    const podSpec = resolver.resolve(template.properties.spec.$ref);
    expect(podSpec.properties.containers.type).toBe('array');
  });

  it('should find full definition from short name', async () => {
    const schemaData = await loadSchema();
    const resolver = new SchemaResolver(schemaData);
    const fullPod = resolver.findResourceDefinition('Pod', 'v1');
    expect(fullPod).toBe('io.k8s.api.core.v1.Pod');
    const fullDep = resolver.findResourceDefinition('Deployment', 'apps/v1');
    expect(fullDep).toBe('io.k8s.api.apps.v1.Deployment');
  });
});
