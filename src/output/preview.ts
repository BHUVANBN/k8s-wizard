import chalk from 'chalk';
import { highlight } from 'cli-highlight';

export function previewYaml(yamlContent: string) {
  console.log(chalk.blue('\n──────────────── Preview ────────────────'));
  
  console.log(highlight(yamlContent, { language: 'yaml', ignoreIllegals: true }));
  
  console.log(chalk.blue('─────────────────────────────────────────\n'));
}
