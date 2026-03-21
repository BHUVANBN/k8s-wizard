import chalk from 'chalk';
import { highlight } from 'cli-highlight';
export class LearnRenderer {
    static renderTopic(topic) {
        console.log(`\n${chalk.bold.green(topic.title)}`);
        console.log(`\n  ${topic.body}\n`);
        if (topic.yaml) {
            console.log(`\n  ${chalk.yellow('Example YAML:')}`);
            console.log(highlight(topic.yaml, { language: 'yaml' }).split('\n').map(line => `  ${line}`).join('\n'));
        }
        console.log('');
    }
    static renderBody(body) {
        console.log(chalk.blue('\n  ──────────────────────────────────────────────────────'));
        console.log(`\n  ${body}`);
        console.log(chalk.blue('  ──────────────────────────────────────────────────────\n'));
    }
}
//# sourceMappingURL=renderer.js.map