import chalk from 'chalk';
import { highlight } from 'cli-highlight';
import { CURRICULUM } from './curriculum.js';
import type { TopicDoc } from './curriculum.js';
import { TuiLayout, wrapText } from '../utils/tui-layout.js';
import { startKeyLoop, requireInteractive } from '../utils/terminal.js';
import type { Key } from '../utils/terminal.js';

interface TreeItem {
  id: string;
  depth: number;
  hasChildren: boolean;
  isExpanded: boolean;
}

/** Maps each topic id to its parent id. */
function buildParentMap(): Map<string, string> {
  const parents = new Map<string, string>();
  for (const topic of Object.values(CURRICULUM.topics)) {
    for (const child of topic.children ?? []) parents.set(child, topic.id);
  }
  return parents;
}

/** Finds a topic by exact id, or by a case-insensitive id/title fragment. */
export function findTopic(query: string): TopicDoc | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const topics = Object.values(CURRICULUM.topics);
  return (
    CURRICULUM.topics[query] ??
    topics.find((t) => t.id.toLowerCase() === q) ??
    topics.find((t) => t.title.toLowerCase().replace(/^\d+\s*—\s*/, '') === q) ??
    topics.find((t) => t.id.toLowerCase().includes(q) || t.title.toLowerCase().includes(q))
  );
}

/** Renders a topic as plain lines for the doc pane (also used by tests). */
export function renderDocLines(topic: TopicDoc, width: number): string[] {
  const lines: string[] = [];
  lines.push(chalk.white.bold(topic.title));
  lines.push(chalk.gray('─'.repeat(Math.max(10, width))));
  lines.push(chalk.cyan.italic(topic.type));
  lines.push('');

  for (const l of wrapText(topic.body, width - 1)) lines.push(' ' + chalk.gray(l));
  lines.push('');

  if (topic.children?.length) {
    lines.push(chalk.blue(' In this chapter:'));
    for (const id of topic.children) {
      const child = CURRICULUM.topics[id];
      if (child) lines.push(chalk.gray(`  • ${child.title}`));
    }
    lines.push('');
  }

  if (topic.yaml) {
    lines.push(chalk.blue(' Example:'));
    const highlighted = highlight(topic.yaml.trim(), { language: 'yaml', ignoreIllegals: true });
    highlighted.split('\n').forEach((l) => lines.push('  ' + l));
    lines.push('');
  }

  if (topic.seeAlso?.length) {
    lines.push(chalk.blue(' See also: ') + chalk.gray(topic.seeAlso.join(', ')));
    lines.push('');
  }

  if (topic.generateLink) {
    lines.push(chalk.green(` ▶ Press G to generate a ${topic.generateLink} now`));
  }

  return lines;
}

export class LearnEngine {
  private cursorY = 0;
  private expanded: Set<string> = new Set();
  private flatTree: TreeItem[] = [];
  private scrollOffset = 0;
  private docScroll = 0;
  private lastDocId: string | null = null;
  private message = '';
  private readonly parents = buildParentMap();

  constructor() {
    this.refreshFlatTree();
  }

  /** Opens the curriculum. Resolves with a resource kind to generate, or undefined when the user quits. */
  async start(initialTopicId?: string): Promise<string | undefined> {
    requireInteractive('The learn command');

    if (initialTopicId) {
      const topic = findTopic(initialTopicId);
      if (topic) this.focusTopic(topic.id);
      else this.message = `Unknown topic "${initialTopicId}"`;
    }

    TuiLayout.enterAlternateScreen();

    return new Promise((resolve) => {
      const finish = (val?: string) => {
        loop.stop();
        TuiLayout.exitAlternateScreen();
        resolve(val);
      };

      const onKey = (_str: string | undefined, key: Key) => {
        this.message = '';
        const name = key.name;
        const item = this.flatTree[this.cursorY];

        if ((key.ctrl && name === 'c') || name === 'q' || name === 'escape') return finish(undefined);

        if (name === 'up' || name === 'k') this.cursorY = Math.max(0, this.cursorY - 1);
        else if (name === 'down' || name === 'j') this.cursorY = Math.min(this.flatTree.length - 1, this.cursorY + 1);
        else if (name === 'home') this.cursorY = 0;
        else if (name === 'end') this.cursorY = this.flatTree.length - 1;
        else if (name === 'right' || name === 'l') {
          if (item?.hasChildren && !item.isExpanded) this.toggle(item.id);
        } else if (name === 'left' || name === 'h') {
          if (item?.hasChildren && item.isExpanded) this.toggle(item.id);
          else if (item) {
            const parent = this.parents.get(item.id);
            if (parent) this.cursorY = Math.max(0, this.flatTree.findIndex((t) => t.id === parent));
          }
        } else if (name === 'return' || name === 'space') {
          if (item?.hasChildren) this.toggle(item.id);
        } else if (name === 'pagedown' || name === 'n' || name === ']') {
          this.docScroll += this.docPage();
        } else if (name === 'pageup' || name === 'p' || name === '[') {
          this.docScroll = Math.max(0, this.docScroll - this.docPage());
        } else if (name === 'g') {
          const topic = item ? CURRICULUM.topics[item.id] : undefined;
          if (topic?.generateLink) return finish(topic.generateLink);
          this.message = 'No generator for this topic';
        }

        this.render();
      };

      const loop = startKeyLoop(onKey, () => this.render());
      this.render();
    });
  }

  private docPage(): number {
    return Math.max(1, TuiLayout.contentHeight(process.stdout.rows || 24) - 2);
  }

  private toggle(id: string) {
    if (this.expanded.has(id)) this.expanded.delete(id);
    else this.expanded.add(id);
    this.refreshFlatTree();
  }

  /** Expands all ancestors of a topic and moves the cursor onto it. */
  private focusTopic(id: string) {
    let parent = this.parents.get(id);
    while (parent) {
      this.expanded.add(parent);
      parent = this.parents.get(parent);
    }
    this.refreshFlatTree();
    const idx = this.flatTree.findIndex((i) => i.id === id);
    if (idx !== -1) this.cursorY = idx;
  }

  private refreshFlatTree() {
    this.flatTree = [];
    const addChildren = (ids: string[], depth: number) => {
      for (const id of ids) {
        const topic = CURRICULUM.topics[id];
        if (!topic) continue;
        const hasChildren = !!(topic.children && topic.children.length);
        const isExpanded = this.expanded.has(id);
        this.flatTree.push({ id, depth, hasChildren, isExpanded });
        if (hasChildren && isExpanded) addChildren(topic.children!, depth + 1);
      }
    };
    addChildren(CURRICULUM.root, 0);
    this.cursorY = Math.min(this.cursorY, Math.max(0, this.flatTree.length - 1));
  }

  private render() {
    const terminalHeight = process.stdout.rows || 24;
    const terminalWidth = process.stdout.columns || 80;
    const L = Math.min(34, Math.max(24, Math.floor(terminalWidth * 0.3)));
    const contentHeight = TuiLayout.contentHeight(terminalHeight);

    if (this.cursorY < this.scrollOffset) this.scrollOffset = this.cursorY;
    else if (this.cursorY >= this.scrollOffset + contentHeight) this.scrollOffset = this.cursorY - contentHeight + 1;

    const leftLines: string[] = [];
    for (let i = 0; i < contentHeight; i++) {
      const treeIdx = i + this.scrollOffset;
      const item = this.flatTree[treeIdx];
      if (!item) {
        leftLines.push('');
        continue;
      }
      const topic = CURRICULUM.topics[item.id]!;
      const indent = '  '.repeat(item.depth);
      const icon = item.hasChildren ? (item.isExpanded ? '▾ ' : '▸ ') : '· ';
      const text = `${indent}${icon}${topic.title}`;

      if (treeIdx === this.cursorY) leftLines.push(chalk.bgBlue.white(text.padEnd(L)));
      else if (topic.type === 'chapter') leftLines.push(chalk.blue.bold(text));
      else leftLines.push(chalk.gray(text));
    }

    // The doc pane always shows the highlighted item.
    const R = TuiLayout.rightWidth(terminalWidth, L);
    const current = this.flatTree[this.cursorY];
    const topic = current ? CURRICULUM.topics[current.id] : undefined;
    if ((current?.id ?? null) !== this.lastDocId) {
      this.docScroll = 0;
      this.lastDocId = current?.id ?? null;
    }
    const docLines = topic ? renderDocLines(topic, R) : [];
    const maxScroll = Math.max(0, docLines.length - contentHeight);
    this.docScroll = Math.min(this.docScroll, maxScroll);
    const visible = docLines.slice(this.docScroll, this.docScroll + contentHeight);
    if (maxScroll > 0 && this.docScroll < maxScroll && visible.length === contentHeight) {
      visible[visible.length - 1] = chalk.yellow(' ↓ more — PgDn / n');
    }

    const help = topic?.generateLink
      ? ' ↑↓ move · ←→ fold · PgUp/PgDn scroll · G generate · q quit'
      : ' ↑↓ move · ←→ fold · PgUp/PgDn scroll · q quit';
    TuiLayout.renderSplit(
      { title: 'k8s-wizard — learn', leftWidth: L, terminalHeight, terminalWidth },
      leftLines,
      visible,
      this.message ? ` ${chalk.yellow(this.message)}` : help,
      ` ${Object.keys(CURRICULUM.topics).length} topics `
    );
  }
}
