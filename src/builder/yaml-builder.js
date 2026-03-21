import yaml from 'js-yaml';
export class YamlBuilder {
    static build(data) {
        if (Array.isArray(data)) {
            const sortedDocs = this.sortResources(data);
            return sortedDocs.map(doc => this.buildSingle(doc)).join('---\n');
        }
        return this.buildSingle(data);
    }
    static buildSingle(doc) {
        const sortedData = this.sortKeys(doc);
        return yaml.dump(sortedData, {
            indent: 2,
            lineWidth: -1,
            noRefs: true,
            quotingType: '"'
        });
    }
    static sortResources(docs) {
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
            if (aIdx !== -1 && bIdx !== -1)
                return aIdx - bIdx;
            if (aIdx !== -1)
                return -1;
            if (bIdx !== -1)
                return 1;
            return aKind.localeCompare(bKind);
        });
    }
    static sortKeys(data) {
        if (Array.isArray(data)) {
            return data.map(item => this.sortKeys(item));
        }
        if (data !== null && typeof data === 'object') {
            const keys = Object.keys(data).sort((a, b) => {
                const order = ['apiVersion', 'kind', 'metadata', 'spec'];
                const aIdx = order.indexOf(a);
                const bIdx = order.indexOf(b);
                if (aIdx !== -1 && bIdx !== -1)
                    return aIdx - bIdx;
                if (aIdx !== -1)
                    return -1;
                if (bIdx !== -1)
                    return 1;
                return a.localeCompare(b);
            });
            const sorted = {};
            for (const key of keys) {
                sorted[key] = this.sortKeys(data[key]);
            }
            return sorted;
        }
        return data;
    }
}
//# sourceMappingURL=yaml-builder.js.map