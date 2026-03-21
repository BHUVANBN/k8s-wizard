import readline from 'readline';
import chalk from 'chalk';
import { highlight } from 'cli-highlight';
import { CURRICULUM } from './curriculum.js';
import { TuiLayout } from '../utils/tui-layout.js';
export class LearnEngine {
    cursorY = 0;
    expanded = new Set();
    selectedTopicId = null;
    flatTree = [];
    scrollOffset = 0;
    terminalHeight = process.stdout.rows || 24;
    terminalWidth = process.stdout.columns || 80;
    leftWidth = 32;
    constructor() {
        this.refreshFlatTree();
    }
    async start(initialTopicId) {
        TuiLayout.enterAlternateScreen();
        if (initialTopicId) {
            this.selectedTopicId = initialTopicId;
            this.refreshFlatTree();
            const idx = this.flatTree.findIndex(i => i.id === initialTopicId);
            if (idx !== -1)
                this.cursorY = idx;
        }
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
            terminal: true
        });
        readline.emitKeypressEvents(process.stdin, rl);
        if (process.stdin.isTTY) {
            process.stdin.setRawMode(true);
        }
        const onResize = () => {
            this.render();
        };
        process.stdout.on('resize', onResize);
        this.render();
        return new Promise((resolve) => {
            const cleanup = (val) => {
                process.stdout.removeListener('resize', onResize);
                process.stdin.removeListener('keypress', onKeypress);
                process.stdin.setRawMode(false);
                TuiLayout.exitAlternateScreen();
                rl.close();
                resolve(val);
            };
            const onKeypress = (str, key) => {
                if (!key)
                    return;
                if (key.ctrl && key.name === 'c') {
                    cleanup(undefined);
                    return;
                }
                if (key.name === 'up') {
                    if (this.cursorY > 0)
                        this.cursorY--;
                }
                else if (key.name === 'down') {
                    if (this.cursorY < this.flatTree.length - 1)
                        this.cursorY++;
                }
                else if (key.name === 'right') {
                    const item = this.flatTree[this.cursorY];
                    if (item && item.hasChildren && !item.isExpanded) {
                        this.expanded.add(item.id);
                        this.refreshFlatTree();
                    }
                }
                else if (key.name === 'left') {
                    const item = this.flatTree[this.cursorY];
                    if (item && item.hasChildren && item.isExpanded) {
                        this.expanded.delete(item.id);
                        this.refreshFlatTree();
                    }
                }
                else if (key.name === 'return') {
                    const item = this.flatTree[this.cursorY];
                    if (item) {
                        if (item.hasChildren) {
                            if (item.isExpanded)
                                this.expanded.delete(item.id);
                            else
                                this.expanded.add(item.id);
                            this.refreshFlatTree();
                        }
                        else {
                            this.selectedTopicId = item.id;
                        }
                    }
                }
                else if (key.name === 'escape') {
                    this.selectedTopicId = null;
                }
                else if (key.name === 'g' || key.name === 'G') {
                    const topic = this.selectedTopicId ? CURRICULUM.topics[this.selectedTopicId] : null;
                    if (topic && topic.generateLink) {
                        cleanup(topic.generateLink);
                        return;
                    }
                }
                this.render();
            };
            process.stdin.on('keypress', onKeypress);
        });
    }
    refreshFlatTree() {
        this.flatTree = [];
        const addChildren = (ids, depth) => {
            for (const id of ids) {
                const topic = CURRICULUM.topics[id];
                if (!topic)
                    continue;
                const hasChildren = !!(topic.children && topic.children.length);
                const isExpanded = this.expanded.has(id);
                this.flatTree.push({ id, depth, hasChildren, isExpanded });
                if (hasChildren && isExpanded) {
                    addChildren(topic.children, depth + 1);
                }
            }
        };
        addChildren(CURRICULUM.root, 0);
    }
    updateDocPane() {
        const item = this.flatTree[this.cursorY];
        if (item && !item.hasChildren) {
            this.selectedTopicId = item.id;
        }
    }
    render() {
        this.terminalHeight = process.stdout.rows || 24;
        this.terminalWidth = process.stdout.columns || 80;
        const L = 28;
        const contentHeight = Math.max(0, this.terminalHeight - 6);
        // Auto-scroll
        if (this.cursorY < this.scrollOffset) {
            this.scrollOffset = this.cursorY;
        }
        else if (this.cursorY >= this.scrollOffset + contentHeight) {
            this.scrollOffset = this.cursorY - contentHeight + 1;
        }
        const leftLines = [];
        for (let i = 0; i < contentHeight; i++) {
            const treeIdx = i + this.scrollOffset;
            const item = this.flatTree[treeIdx];
            if (item) {
                const topic = CURRICULUM.topics[item.id];
                const isHover = this.cursorY === treeIdx;
                const isReading = this.selectedTopicId === item.id;
                const indent = ' '.repeat(item.depth * 2);
                const icon = item.hasChildren ? (item.isExpanded ? '▾ ' : '▸ ') : '  ';
                const rawLabel = topic.title;
                // Truncate
                let label = (indent + icon + rawLabel).substring(0, L);
                if ((indent + icon + rawLabel).length > L)
                    label = label.substring(0, L - 3) + '...';
                if (isHover) {
                    leftLines.push(chalk.bgBlue.white(label.padEnd(L)));
                }
                else if (isReading) {
                    leftLines.push(chalk.cyan.bold(label.padEnd(L)));
                }
                else {
                    // Color based on type
                    let colored = label;
                    const prefixLen = indent.length + icon.length;
                    const actualText = label.substring(prefixLen);
                    const prefix = label.substring(0, prefixLen);
                    if (topic.type === 'chapter')
                        colored = prefix + chalk.blue.bold(actualText);
                    else if (item.hasChildren)
                        colored = prefix + chalk.white(actualText);
                    else
                        colored = prefix + chalk.gray(actualText);
                    leftLines.push(colored + ' '.repeat(Math.max(0, L - label.length)));
                }
            }
            else {
                leftLines.push(' '.repeat(L));
            }
        }
        const R = Math.max(10, this.terminalWidth - L - 6);
        const activeDoc = this.selectedTopicId ? CURRICULUM.topics[this.selectedTopicId] : null;
        const docLines = activeDoc ? this.renderDocLines(activeDoc, R) : [];
        const status = this.selectedTopicId ? ` Reading: ${this.selectedTopicId}` : ' Use arrows to navigate, Enter to select';
        const stats = `${this.flatTree.length} topics `;
        TuiLayout.renderSplit({
            title: 'k8s-wizard — learn',
            leftWidth: L,
            terminalHeight: this.terminalHeight,
            terminalWidth: this.terminalWidth
        }, leftLines, docLines, status, stats);
    }
    renderDocLines(topic, width) {
        const lines = [];
        lines.push(chalk.white.bold(topic.title));
        lines.push(chalk.gray('─'.repeat(width)));
        lines.push(chalk.cyan.italic(topic.type));
        lines.push('');
        // Wrap body
        const words = topic.body.split(/\s+/);
        let curLine = '';
        for (const w of words) {
            if ((curLine + w).length > width - 2) {
                lines.push(' ' + chalk.gray(curLine.trim()));
                curLine = w + ' ';
            }
            else {
                curLine += w + ' ';
            }
        }
        if (curLine)
            lines.push(' ' + chalk.gray(curLine.trim()));
        lines.push('');
        if (topic.yaml) {
            lines.push(chalk.blue(' Example YAML:'));
            const highlighted = highlight(topic.yaml, { language: 'yaml' });
            highlighted.split('\n').forEach(l => lines.push('  ' + l));
            lines.push('');
        }
        if (topic.generateLink) {
            lines.push(chalk.green(' 🚀 Generate one now → [ Key: G ]'));
        }
        return lines;
    }
}
//# sourceMappingURL=engine.js.map