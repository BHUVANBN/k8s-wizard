import type { K8sSchema } from './loader.js';
export declare class SchemaResolver {
    private schema;
    constructor(schema: K8sSchema);
    resolve(ref: string): any;
    getDefinition(name: string): any;
    findResourceDefinition(kind: string, apiVersion: string): string | undefined;
    getAllResourceTypes(): {
        kind: string;
        apiVersion: string;
        defName: string;
    }[];
}
//# sourceMappingURL=resolver.d.ts.map