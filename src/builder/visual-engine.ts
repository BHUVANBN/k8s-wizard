import chalk from 'chalk';
import yaml from 'js-yaml';
import { input } from '@inquirer/prompts';
import { highlight } from 'cli-highlight';
import { TuiLayout } from '../utils/tui-layout.js';
import { startKeyLoop, requireInteractive } from '../utils/terminal.js';
import type { Key, KeyLoop } from '../utils/terminal.js';
import { YamlBuilder } from './yaml-builder.js';

type PathSeg = string | number;

export interface Row {
  path: PathSeg[];
  depth: number;
  kind: 'scalar' | 'object' | 'array';
  label: string;
  value: any;
}

/** Flattens a document into editor rows, in the same key order as the generated YAML. */
export function flattenRows(data: any): Row[] {
  const rows: Row[] = [];
  const walk = (obj: any, path: PathSeg[], depth: number) => {
    if (Array.isArray(obj)) {
      obj.forEach((val, i) => {
        const p = [...path, i];
        if (Array.isArray(val)) {
          rows.push({ path: p, depth, kind: 'array', label: `- [${i}]`, value: val });
          walk(val, p, depth + 1);
        } else if (val !== null && typeof val === 'object') {
          rows.push({ path: p, depth, kind: 'object', label: `- [${i}]`, value: val });
          walk(val, p, depth + 1);
        } else {
          rows.push({ path: p, depth, kind: 'scalar', label: '-', value: val });
        }
      });
      return;
    }
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      const p = [...path, key];
      if (Array.isArray(val)) {
        rows.push({ path: p, depth, kind: 'array', label: key, value: val });
        walk(val, p, depth + 1);
      } else if (val !== null && typeof val === 'object') {
        rows.push({ path: p, depth, kind: 'object', label: key, value: val });
        walk(val, p, depth + 1);
      } else {
        rows.push({ path: p, depth, kind: 'scalar', label: key, value: val });
      }
    }
  };
  walk(data, [], 0);
  return rows;
}

function getAt(obj: any, path: PathSeg[]): any {
  return path.reduce((cur, seg) => (cur == null ? undefined : cur[seg as any]), obj);
}

function pathLabel(path: PathSeg[]): string {
  return path.map((s, i) => (typeof s === 'number' ? `[${s}]` : i === 0 ? s : `.${s}`)).join('') || '(root)';
}

/** Parses an edited value, keeping the original type where it makes sense. */
export function parseEditedValue(raw: string, previous: any): any {
  if (typeof previous === 'string') return raw;
  if (typeof previous === 'number') {
    const n = Number(raw);
    return raw.trim() !== '' && !Number.isNaN(n) ? n : raw;
  }
  if (typeof previous === 'boolean') {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return raw;
  }
  // New values: interpret as YAML so `3`, `true`, `[a, b]` and `{}` work; quote to force a string.
  try {
    const v = yaml.load(raw);
    return v === undefined ? raw : v;
  } catch {
    return raw;
  }
}

export class VisualEngine {
  private data: any;
  private readonly original: any;
  private rows: Row[] = [];
  private cursorY = 0;
  private scrollOffset = 0;
  private history: any[] = [];
  private message = '';
  private busy = false;
  private loop: KeyLoop | undefined;

  constructor(_resolver: unknown, initialData: any = {}) {
    this.original = structuredClone(initialData);
    this.data = YamlBuilder.normalize(structuredClone(initialData));
    this.refreshRows();
  }

  /** Opens the editor. Resolves with the edited document, or the original if cancelled. */
  async start(): Promise<any> {
    requireInteractive('The visual builder');
    TuiLayout.enterAlternateScreen();

    return new Promise((resolve) => {
      const finish = (result: any) => {
        this.loop?.stop();
        TuiLayout.exitAlternateScreen();
        resolve(result);
      };

      const onKey = (str: string | undefined, key: Key) => {
        if (this.busy) return;
        this.message = '';
        const name = key.name;

        if ((key.ctrl && name === 'c') || name === 'escape' || name === 'q') return finish(this.original);
        if (name === 's') return finish(this.data);

        if (name === 'up' || name === 'k') this.move(-1);
        else if (name === 'down' || name === 'j') this.move(1);
        else if (name === 'pageup') this.move(-this.pageSize());
        else if (name === 'pagedown') this.move(this.pageSize());
        else if (name === 'home') this.cursorY = 0;
        else if (name === 'end') this.cursorY = Math.max(0, this.rows.length - 1);
        else if (name === 'return' || name === 'e') void this.runAction(() => this.editSelected());
        else if (name === 'a') void this.runAction(() => this.addField());
        else if (name === 'd' || name === 'delete' || name === 'backspace') this.deleteSelected();
        else if (name === 'u') this.undo();

        this.render();
      };

      this.loop = startKeyLoop(onKey, () => this.render());
      this.render();
    });
  }

  private pageSize(): number {
    return Math.max(1, TuiLayout.contentHeight(process.stdout.rows || 24) - 1);
  }

  private move(delta: number) {
    this.cursorY = Math.min(Math.max(0, this.cursorY + delta), Math.max(0, this.rows.length - 1));
  }

  private refreshRows() {
    this.rows = flattenRows(this.data);
    this.cursorY = Math.min(this.cursorY, Math.max(0, this.rows.length - 1));
  }

  private snapshot() {
    this.history.push(structuredClone(this.data));
    if (this.history.length > 100) this.history.shift();
  }

  private undo() {
    const prev = this.history.pop();
    if (prev === undefined) {
      this.message = 'Nothing to undo';
      return;
    }
    this.data = prev;
    this.refreshRows();
    this.message = 'Undone';
  }

  /** Runs an action that needs line input: pauses raw key handling while an inquirer prompt is shown. */
  private async runAction(action: () => Promise<void>) {
    this.busy = true;
    this.loop?.pause();
    process.stdout.write('\x1b[2J\x1b[H\x1b[?25h');
    try {
      await action();
    } catch (err: any) {
      if (err?.name !== 'ExitPromptError' && err?.name !== 'AbortPromptError') this.message = `Error: ${err.message}`;
      else this.message = 'Cancelled';
    } finally {
      process.stdout.write('\x1b[?25l\x1b[2J');
      this.busy = false;
      this.loop?.resume();
      this.render();
    }
  }

  private async editSelected() {
    const row = this.rows[this.cursorY];
    if (!row) return;
    if (row.kind !== 'scalar') {
      this.message = `${pathLabel(row.path)} is ${row.kind === 'array' ? 'a list' : 'an object'} — press "a" to add to it`;
      return;
    }
    const raw = await input({
      message: `New value for ${chalk.green(pathLabel(row.path))}:`,
      default: row.value === null || row.value === undefined ? '' : String(row.value)
    });
    const parent = getAt(this.data, row.path.slice(0, -1));
    const last = row.path[row.path.length - 1]!;
    this.snapshot();
    parent[last as any] = parseEditedValue(raw, row.value);
    this.refreshRows();
    this.message = `Updated ${pathLabel(row.path)}`;
  }

  private async addField() {
    const row = this.rows[this.cursorY];
    // Decide where the new value goes: into the selected object/list, or next to the selected scalar.
    let targetPath: PathSeg[] = [];
    if (row) targetPath = row.kind === 'scalar' ? row.path.slice(0, -1) : row.path;
    const target = targetPath.length ? getAt(this.data, targetPath) : this.data;

    if (Array.isArray(target)) {
      const raw = await input({
        message: `Append to ${chalk.green(pathLabel(targetPath))} ${chalk.gray('(YAML value, e.g. nginx, 8080, {name: web})')}:`
      });
      if (!raw.trim()) return;
      this.snapshot();
      target.push(parseEditedValue(raw, undefined));
      this.refreshRows();
      this.message = `Appended to ${pathLabel(targetPath)}`;
      return;
    }

    const key = (
      await input({
        message: `New field name inside ${chalk.green(pathLabel(targetPath))} ${chalk.gray('(dots create nesting, e.g. resources.limits.cpu)')}:`,
        validate: (v) => (v.trim() ? true : 'Enter a field name')
      })
    ).trim();
    const raw = await input({ message: `Value for ${chalk.green(key)} ${chalk.gray('(YAML: text, number, true/false, [list] or {} for an object)')}:` });

    this.snapshot();
    const parts = key.split('.').filter(Boolean);
    let cur = target;
    for (const part of parts.slice(0, -1)) {
      if (cur[part] === null || typeof cur[part] !== 'object') cur[part] = {};
      cur = cur[part];
    }
    // In string maps (labels, ConfigMap data, ...) keep new values as strings too.
    const siblings = Object.values(cur);
    const stringMap = siblings.length > 0 && siblings.every((v) => typeof v === 'string');
    cur[parts[parts.length - 1]!] = raw.trim() ? parseEditedValue(raw, stringMap ? '' : undefined) : {};
    this.data = YamlBuilder.normalize(this.data);
    this.refreshRows();
    const idx = this.rows.findIndex((r) => pathLabel(r.path) === pathLabel([...targetPath, ...parts]));
    if (idx !== -1) this.cursorY = idx;
    this.message = `Added ${pathLabel([...targetPath, ...parts])}`;
  }

  private deleteSelected() {
    const row = this.rows[this.cursorY];
    if (!row) return;
    if (row.path.length === 1 && (row.path[0] === 'apiVersion' || row.path[0] === 'kind')) {
      this.message = `${row.path[0]} cannot be removed`;
      return;
    }
    const parent = row.path.length > 1 ? getAt(this.data, row.path.slice(0, -1)) : this.data;
    const last = row.path[row.path.length - 1]!;
    this.snapshot();
    if (Array.isArray(parent)) parent.splice(last as number, 1);
    else delete parent[last as string];
    this.refreshRows();
    this.message = `Removed ${pathLabel(row.path)} (u to undo)`;
  }

  private render() {
    const terminalHeight = process.stdout.rows || 24;
    const terminalWidth = process.stdout.columns || 80;
    const L = Math.min(44, Math.max(28, Math.floor(terminalWidth * 0.4)));
    const contentHeight = TuiLayout.contentHeight(terminalHeight);

    if (this.cursorY < this.scrollOffset) this.scrollOffset = this.cursorY;
    else if (this.cursorY >= this.scrollOffset + contentHeight) this.scrollOffset = this.cursorY - contentHeight + 1;

    const leftLines: string[] = [];
    for (let i = 0; i < contentHeight; i++) {
      const idx = i + this.scrollOffset;
      const row = this.rows[idx];
      if (!row) {
        leftLines.push(this.rows.length === 0 && idx === 0 ? chalk.gray('(empty — press "a" to add a field)') : '');
        continue;
      }
      const indent = '  '.repeat(row.depth);
      let text: string;
      if (row.kind === 'scalar') {
        const shown = row.value === null ? 'null' : typeof row.value === 'string' ? row.value : String(row.value);
        text = `${indent}${row.label}${row.label === '-' ? ' ' : ': '}${shown}`;
      } else {
        const size = row.kind === 'array' ? `[${(row.value as any[]).length}]` : '{…}';
        text = `${indent}${row.label} ${size}`;
      }
      if (idx === this.cursorY) leftLines.push(chalk.bgBlue.white(text.padEnd(L)));
      else if (row.kind === 'scalar') leftLines.push(chalk.white(text));
      else leftLines.push(chalk.cyan(text));
    }

    const yamlText = YamlBuilder.build(this.data);
    const yamlLines = highlight(yamlText, { language: 'yaml', ignoreIllegals: true }).split('\n');
    // Keep the YAML pane roughly aligned with the selected row.
    const maxRight = Math.max(0, yamlLines.length - contentHeight);
    const rightOffset = Math.min(maxRight, Math.max(0, this.cursorY - Math.floor(contentHeight / 2)));
    const rightLines = yamlLines.slice(rightOffset, rightOffset + contentHeight);

    const help = ' ↑↓ move · Enter edit · a add · d delete · u undo · s save · q cancel';
    TuiLayout.renderSplit(
      { title: 'k8s-wizard — visual builder', leftWidth: L, terminalHeight, terminalWidth },
      leftLines,
      rightLines,
      this.message ? ` ${chalk.yellow(this.message)}` : help,
      ` ${this.cursorY + 1}/${this.rows.length} `
    );
  }
}
