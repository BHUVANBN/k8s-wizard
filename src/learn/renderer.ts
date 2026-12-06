import chalk from 'chalk';
import { highlight } from 'cli-highlight';
import type { TopicDoc } from './curriculum.js';
import { wrapText } from '../utils/tui-layout.js';

/** Plain (non-TUI) rendering of a topic, used when stdout is not an interactive terminal. */
export class LearnRenderer {
  static renderTopic(topic: TopicDoc) {
    const width = Math.min(process.stdout.columns || 80, 100) - 4;
    console.log(`\n${chalk.bold.green(topic.title)}\n`);
    for (const line of wrapText(topic.body, width)) console.log(`  ${line}`);

    if (topic.yaml) {
      console.log(`\n  ${chalk.yellow('Example YAML:')}`);
      const body = process.stdout.isTTY ? highlight(topic.yaml.trim(), { language: 'yaml', ignoreIllegals: true }) : topic.yaml.trim();
      console.log(body.split('\n').map((line) => `    ${line}`).join('\n'));
    }
    if (topic.generateLink) {
      console.log(`\n  ${chalk.cyan(`Generate one: k8s-wizard generate ${topic.generateLink}`)}`);
    }
    console.log('');
  }
}
