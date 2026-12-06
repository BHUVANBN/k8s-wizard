import yaml from 'js-yaml';

/** Keys that conventionally come first, in this order; everything else is alphabetical. */
const KEY_ORDER = ['apiVersion', 'kind', 'metadata', 'name', 'namespace', 'labels', 'annotations', 'spec'];

export class YamlBuilder {
  static build(data: any): string {
    if (Array.isArray(data)) {
      const sortedDocs = this.sortResources(data);
      return sortedDocs.map(doc => this.buildSingle(doc)).join('---\n');
    }
    return this.buildSingle(data);
  }

  private static buildSingle(doc: any): string {
    const sortedData = this.normalize(doc);
    return yaml.dump(sortedData, {
      indent: 2,
      lineWidth: -1,
      noRefs: true,
      quotingType: '"'
    });
  }

  private static sortResources(docs: any[]): any[] {
    const priority = [
      'Namespace',
      'ResourceQuota',
      'LimitRange',
      'StorageClass',
      'PersistentVolume',
      'PersistentVolumeClaim',
      'ConfigMap',
      'Secret',
      'ServiceAccount',
      'Role',
      'ClusterRole',
      'RoleBinding',
      'ClusterRoleBinding',
      'Deployment',
      'StatefulSet',
      'DaemonSet',
      'Job',
      'CronJob',
      'Service',
      'Ingress'
    ];

    return [...docs].sort((a, b) => {
      const aKind = a.kind || '';
      const bKind = b.kind || '';
      const aIdx = priority.indexOf(aKind);
      const bIdx = priority.indexOf(bKind);

      if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
      if (aIdx !== -1) return -1;
      if (bIdx !== -1) return 1;
      return aKind.localeCompare(bKind);
    });
  }

  /** Returns a copy with keys in conventional Kubernetes order (the order used in the YAML output). */
  static normalize(data: any): any {
    if (Array.isArray(data)) {
      return data.map(item => this.normalize(item));
    }
    
    if (data !== null && typeof data === 'object') {
      const keys = Object.keys(data).sort((a, b) => {
        const aIdx = KEY_ORDER.indexOf(a);
        const bIdx = KEY_ORDER.indexOf(b);
        
        if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
        if (aIdx !== -1) return -1;
        if (bIdx !== -1) return 1;
        
        return a.localeCompare(b);
      });

      const sorted: any = {};
      for (const key of keys) {
        sorted[key] = this.normalize(data[key]);
      }
      return sorted;
    }
    
    return data;
  }
}
