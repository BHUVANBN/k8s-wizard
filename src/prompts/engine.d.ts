import { SchemaResolver } from '../schema/resolver.js';
export interface PromptContext {
    resolver: SchemaResolver;
    path: string[];
    showAdvanced: boolean;
    rootData: any;
}
export declare class PromptEngine {
    private resolver;
    constructor(resolver: SchemaResolver);
    promptResource(defName: string): Promise<any>;
    promptObject(definition: any, context: PromptContext, initialValue?: any): Promise<any>;
    promptField(name: string, definition: any, context: PromptContext): Promise<any>;
    maybeShowHint(key: string, schemaDescription?: string): Promise<void>;
    private getMetadataName;
}
//# sourceMappingURL=engine.d.ts.map