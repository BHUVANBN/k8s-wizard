import chalk from 'chalk';

const ANSI_PATTERN = /\x1b\[[0-9;?]*[A-Za-z]/g;

export function stripAnsi(s: string): string {
  return s.replace(ANSI_PATTERN, '');
}

/** Terminal column width of one code point (wide for emoji / CJK, 0 for combining marks). */
function charWidth(cp: number): number {
  if (cp === 0xfe0f || cp === 0x200d || (cp >= 0x300 && cp <= 0x36f)) return 0;
  if (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  ) {
    return 2;
  }
  return 1;
}

/** Visible width of a string, ignoring ANSI escape codes. */
export function visibleWidth(s: string): number {
  let w = 0;
  for (const ch of stripAnsi(s)) w += charWidth(ch.codePointAt(0)!);
  return w;
}

/**
 * Truncates (keeping ANSI styling intact) and pads a string to exactly `width` columns.
 * Tabs are expanded to two spaces so they cannot break the layout.
 */
export function fitToWidth(s: string, width: number): string {
  if (width <= 0) return '';
  const input = s.replace(/\t/g, '  ');
  const overflow = visibleWidth(input) > width;
  // When the text does not fit, keep one column for the ellipsis.
  const limit = overflow ? width - 1 : width;
  let out = '';
  let w = 0;
  let i = 0;
  const ansi = new RegExp(ANSI_PATTERN.source, 'y');
  while (i < input.length) {
    ansi.lastIndex = i;
    const m = input[i] === '\x1b' ? ansi.exec(input) : null;
    if (m) {
      out += m[0];
      i += m[0].length;
      continue;
    }
    const cp = input.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const cw = charWidth(cp);
    if (w + cw > limit) break;
    out += ch;
    w += cw;
    i += ch.length;
  }
  if (overflow) {
    out += '\x1b[0m' + chalk.gray('…');
    w += 1;
  }
  return out + '\x1b[0m' + ' '.repeat(Math.max(0, width - w));
}

/** Word-wraps plain text to `width` columns, keeping explicit line breaks. */
export function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  const max = Math.max(10, width);
  for (const paragraph of text.split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    const indentMatch = /^(\s*(?:[-*•]|\d+\.)?\s*)/.exec(paragraph);
    const hanging = ' '.repeat(Math.min(visibleWidth(indentMatch?.[1] ?? ''), 8));
    let cur = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = cur ? `${cur} ${word}` : word;
      if (visibleWidth(candidate) > max && cur) {
        lines.push(cur);
        cur = hanging + word;
      } else {
        cur = candidate;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

export interface LayoutOptions {
  title: string;
  leftWidth: number;
  terminalHeight: number;
  terminalWidth: number;
}

export class TuiLayout {
  /** Number of content rows available for a given terminal height. */
  static contentHeight(terminalHeight: number): number {
    return Math.max(1, terminalHeight - 6);
  }

  /** Width of the right pane for the given options. */
  static rightWidth(terminalWidth: number, leftWidth: number): number {
    return Math.max(10, terminalWidth - leftWidth - 7);
  }

  static renderSplit(
    options: LayoutOptions,
    leftLines: string[],
    rightLines: string[],
    status: string,
    stats: string = ''
  ): void {
    const { title, leftWidth: L, terminalHeight } = options;
    const W = Math.max(options.terminalWidth, L + 20);
    const R = TuiLayout.rightWidth(W, L);
    const contentHeight = TuiLayout.contentHeight(terminalHeight);
    const inner = W - 2;
    const b = chalk.blue;

    const rows: string[] = [];
    rows.push(b('┌' + '─'.repeat(inner) + '┐'));
    rows.push(b('│') + chalk.bold.white(fitToWidth(`  ●  ●  ●   ${title}`, inner)) + b('│'));
    rows.push(b('├' + '─'.repeat(L + 2) + '┬' + '─'.repeat(inner - L - 3) + '┤'));

    for (let i = 0; i < contentHeight; i++) {
      rows.push(
        b('│ ') + fitToWidth(leftLines[i] ?? '', L) + b(' │ ') + fitToWidth(rightLines[i] ?? '', R) + ' '.repeat(Math.max(0, inner - L - 4 - R)) + b('│')
      );
    }

    rows.push(b('├' + '─'.repeat(inner) + '┤'));
    const statsWidth = Math.min(visibleWidth(stats), Math.floor(inner / 2));
    rows.push(b('│') + chalk.dim(fitToWidth(status, inner - statsWidth)) + chalk.dim(fitToWidth(stats, statsWidth)) + b('│'));
    rows.push(b('└' + '─'.repeat(inner) + '┘'));

    // Home cursor, draw, clear anything left below (e.g. after a resize).
    process.stdout.write('\x1b[H' + rows.join('\x1b[K\n') + '\x1b[K\x1b[J');
  }

  static enterAlternateScreen(): void {
    process.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J');
  }

  static exitAlternateScreen(): void {
    process.stdout.write('\x1b[?25h\x1b[?1049l');
  }
}
