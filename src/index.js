#!/usr/bin/env node
import { Command } from 'commander';
import { generateAction } from './commands/generate.js';
import { learnAction } from './commands/learn.js';
import { stackAction } from './commands/stack.js';
const program = new Command();
program
    .name('k8s-wizard')
    .description('Interactive Kubernetes YAML generator and learning tool')
    .version('1.0.0');
program
    .command('generate')
    .description('Generate a new Kubernetes resource YAML')
    .option('-r, --resource <name>', 'Pre-select a resource type')
    .action(async (options) => {
    await generateAction(options.resource);
});
program
    .command('learn')
    .description('Learn Kubernetes concepts interactively')
    .option('-t, --topic <id>', 'Jump directly to a specific topic')
    .action(async (options) => {
    await learnAction(options.topic);
});
program
    .command('stack')
    .description('Generate a complete workload stack (Deployment + Service)')
    .action(async () => {
    await stackAction();
});
program.parse();
//# sourceMappingURL=index.js.map