export interface Hint {
    summary: string;
    details: string;
}
export declare const RESOURCE_HINTS: Record<string, Hint>;
export declare const FIELD_HINTS: Record<string, Hint>;
export declare function getHint(key: string): Hint | undefined;
//# sourceMappingURL=index.d.ts.map