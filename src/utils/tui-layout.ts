import chalk from 'chalk';

export interface LayoutOptions {
  title: string;
  leftWidth: number;
  terminalHeight: number;
  terminalWidth: number;
}

export class TuiLayout {
  static renderSplit(
    options: LayoutOptions,
    leftLines: string[],
    rightLines: string[],
    status: string,
    stats: string = ''
  ): void {
    const { title, leftWidth: L, terminalHeight, terminalWidth } = options;
    const R = Math.max(10, terminalWidth - L - 6);
    const contentHeight = Math.max(0, terminalHeight - 6);

    let output = '\x1b[H'; // Home

    // --- Header ---
    output += chalk.blue('┌' + '─'.repeat(terminalWidth - 2) + '┐\n');
    output += chalk.blue('│') + chalk.bold.white(`  ●  ●  ●   ${title}`.padEnd(terminalWidth - 2).substring(0, terminalWidth - 2)) + chalk.blue('│\n');
    output += chalk.blue('├' + '─'.repeat(L + 1) + '┬' + '─'.repeat(R + 1) + '┤\n');

    // --- Content ---
    for (let i = 0; i < contentHeight; i++) {
      let line = chalk.blue('│ ');
      
      const leftLine = leftLines[i] || '';
      line += leftLine.padEnd(L);
      
      line += chalk.blue(' │ ');

      const rightLine = rightLines[i] || '';
      line += rightLine.padEnd(R);

      line += chalk.blue('│\n');
      output += line;
    }

    // --- Footer ---
    output += chalk.blue('├' + '─'.repeat(terminalWidth - 2) + '┤\n');
    const midWidth = terminalWidth - stats.length - 2;
    output += chalk.blue('│') + chalk.dim(status.padEnd(midWidth).substring(0, midWidth)) + chalk.dim(stats) + chalk.blue('│\n');
    output += chalk.blue('└' + '─'.repeat(terminalWidth - 2) + '┘');

    process.stdout.write(output);
  }

  static enterAlternateScreen(): void {
    process.stdout.write('\x1b[?1049h\x1b[?25l');
  }

  static exitAlternateScreen(): void {
    process.stdout.write('\x1b[?25h\x1b[?1049l');
  }
}
