export interface K8sSchema {
    definitions: {
        [key: string]: any;
    };
    paths: {
        [key: string]: any;
    };
}
export declare function loadSchema(): Promise<K8sSchema>;
//# sourceMappingURL=loader.d.ts.map