export interface LayoutOptions {
    title: string;
    leftWidth: number;
    terminalHeight: number;
    terminalWidth: number;
}
export declare class TuiLayout {
    static renderSplit(options: LayoutOptions, leftLines: string[], rightLines: string[], status: string, stats?: string): void;
    static enterAlternateScreen(): void;
    static exitAlternateScreen(): void;
}
//# sourceMappingURL=tui-layout.d.ts.map