import chalk from 'chalk';
import { highlight } from 'cli-highlight';
import type { TopicDoc } from './curriculum.js';

export class LearnRenderer {
  static renderTopic(topic: TopicDoc) {
    console.log(`\n${chalk.bold.green(topic.title)}`);
    console.log(`\n  ${topic.body}\n`);
    
    if (topic.yaml) {
      console.log(`\n  ${chalk.yellow('Example YAML:')}`);
      console.log(highlight(topic.yaml, { language: 'yaml' }).split('\n').map(line => `  ${line}`).join('\n'));
    }
    console.log('');
  }

  static renderBody(body: string) {
    console.log(chalk.blue('\n  ──────────────────────────────────────────────────────'));
    console.log(`\n  ${body}`);
    console.log(chalk.blue('  ──────────────────────────────────────────────────────\n'));
  }
}
