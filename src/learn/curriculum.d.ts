export type TopicType = 'chapter' | 'section' | 'topic';
export interface TopicDoc {
    id: string;
    title: string;
    type: TopicType;
    body: string;
    yaml?: string;
    seeAlso?: string[];
    generateLink?: string;
    children?: string[];
}
export interface Curriculum {
    root: string[];
    topics: Record<string, TopicDoc>;
}
export declare const CURRICULUM: Curriculum;
//# sourceMappingURL=curriculum.d.ts.map