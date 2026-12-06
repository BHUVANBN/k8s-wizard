import chalk from 'chalk';
import { highlight } from 'cli-highlight';

export function previewYaml(yamlContent: string) {
  const out = process.stdout.isTTY ? highlight(yamlContent, { language: 'yaml', ignoreIllegals: true }) : yamlContent;
  console.log(chalk.blue('\n──────────────── Preview ────────────────'));
  console.log(out.trimEnd());
  console.log(chalk.blue('─────────────────────────────────────────\n'));
}
