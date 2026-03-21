export declare class LearnEngine {
    private cursorY;
    private expanded;
    private selectedTopicId;
    private flatTree;
    private scrollOffset;
    private terminalHeight;
    private terminalWidth;
    private leftWidth;
    constructor();
    start(initialTopicId?: string): Promise<string | undefined>;
    private refreshFlatTree;
    private updateDocPane;
    private render;
    private renderDocLines;
}
//# sourceMappingURL=engine.d.ts.map