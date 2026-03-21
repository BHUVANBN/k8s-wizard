import type { K8sSchema } from './loader.js';

export class SchemaResolver {
  constructor(private schema: K8sSchema) {}

  resolve(ref: string): any {
    if (!ref.startsWith('#/')) {
      throw new Error(`Invalid reference: ${ref}`);
    }

    const parts = ref.split('/').slice(1);
    let current: any = this.schema;

    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        throw new Error(`Could not resolve reference: ${ref} (part: ${part})`);
      }
    }

    return current;
  }

  getDefinition(name: string): any {
    return this.schema.definitions[name];
  }

  findResourceDefinition(kind: string, apiVersion: string): string | undefined {
    // Kubernetes schema definitions usually look like: io.k8s.api.apps.v1.Deployment
    // We need to find the one that matches kind and apiVersion
    
    const versionParts = apiVersion.split('/');
    const group = versionParts.length > 1 ? versionParts[0] : 'core';
    const version = versionParts.length > 1 ? versionParts[1] : versionParts[0];

    for (const defName in this.schema.definitions) {
      const def = this.schema.definitions[defName];
      const gvk = def['x-kubernetes-group-version-kind']?.[0];
      
      if (gvk && gvk.kind === kind && gvk.version === version) {
        // If there's a group, check it too, but 'core' is often implicit or handled differently
        if (group === 'core' || !gvk.group || gvk.group === group) {
           return defName;
        }
      }
    }
    
    return undefined;
  }
  
  getAllResourceTypes(): { kind: string, apiVersion: string, defName: string }[] {
    const resources: { kind: string, apiVersion: string, defName: string }[] = [];
    for (const defName in this.schema.definitions) {
      const def = this.schema.definitions[defName];
      const gvk = def['x-kubernetes-group-version-kind']?.[0];
      if (gvk) {
        const group = gvk.group ? `${gvk.group}/` : '';
        resources.push({
          kind: gvk.kind,
          apiVersion: `${group}${gvk.version}`,
          defName
        });
      }
    }
    return resources.sort((a, b) => a.kind.localeCompare(b.kind));
  }
}
