#!/usr/bin/env node
import { createRequire } from 'module';
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { generateAction } from './commands/generate.js';
import { learnAction } from './commands/learn.js';
import { stackAction } from './commands/stack.js';
import { validateAction } from './commands/validate.js';
import { downloadSchema } from './schema/fetcher.js';
import { findSchemaPath, schemaCandidates, userCacheSchemaPath } from './schema/loader.js';

const pkg = createRequire(import.meta.url)('../package.json') as { version: string };

/** Turns any error into a friendly message and an exit code. */
function handleError(err: any): never {
  // Leave any alternate screen / hidden cursor a TUI may have set.
  if (process.stdout.isTTY) process.stdout.write('\x1b[?25h');

  if (err?.name === 'ExitPromptError' || err?.name === 'AbortPromptError') {
    console.log(chalk.gray('\nCancelled.'));
    process.exit(130);
  }
  const known = ['SchemaNotFoundError', 'NotInteractiveError', 'UnknownResourceError'];
  console.error(chalk.red(`\n✖ ${err?.message ?? err}`));
  if (!known.includes(err?.name) && process.env.DEBUG) console.error(err?.stack);
  else if (!known.includes(err?.name)) console.error(chalk.gray('  (set DEBUG=1 for a stack trace)'));
  process.exit(1);
}

const wrap =
  <A extends unknown[]>(fn: (...args: A) => Promise<void>) =>
  async (...args: A) => {
    try {
      await fn(...args);
    } catch (err) {
      handleError(err);
    }
  };

const program = new Command();

program
  .name('k8s-wizard')
  .description('Interactive Kubernetes YAML generator and learning tool')
  .version(pkg.version);

program
  .command('generate')
  .alias('gen')
  .description('Generate any Kubernetes resource YAML, field by field')
  .argument('[resource]', 'resource kind, e.g. Deployment, ingress, "HorizontalPodAutoscaler@autoscaling/v2"')
  .option('-r, --resource <kind>', 'same as the [resource] argument')
  .option('-o, --output <file>', 'write the YAML to this file without asking')
  .action(
    wrap(async (resource: string | undefined, options: { resource?: string; output?: string }) => {
      await generateAction(resource ?? options.resource, options.output ? { output: options.output } : {});
    })
  );

program
  .command('stack')
  .description('Generate a linked Deployment + Service (+ optional Ingress)')
  .option('-o, --output <file>', 'write the YAML to this file without asking')
  .action(
    wrap(async (options: { output?: string }) => {
      await stackAction(options.output ? { output: options.output } : {});
    })
  );

program
  .command('learn')
  .description('Learn Kubernetes concepts in an interactive terminal UI')
  .option('-t, --topic <id>', 'open a topic directly (id or part of its title, e.g. "probes")')
  .option('-l, --list', 'print all topics and their ids')
  .action(
    wrap(async (options: { topic?: string; list?: boolean }) => {
      await learnAction({ ...(options.topic ? { topic: options.topic } : {}), ...(options.list ? { list: true } : {}) });
    })
  );

program
  .command('validate')
  .description('Check YAML files against the Kubernetes schema (offline): unknown fields, missing required fields, wrong types')
  .argument('<files...>', 'YAML files to check (multi-document files are supported)')
  .action(
    wrap(async (files: string[]) => {
      await validateAction(files);
    })
  );

program
  .command('fetch-schema')
  .description('Download (or update) the Kubernetes OpenAPI schema used by the generator')
  .option('-k, --k8s-version <version>', 'Kubernetes minor version, e.g. 1.31, "latest" (newest release) or "master" (unreleased)', 'latest')
  .action(
    wrap(async (options: { k8sVersion: string }) => {
      const target = (await findSchemaPath()) ?? userCacheSchemaPath();
      const spinner = ora(`Downloading Kubernetes ${options.k8sVersion} schema...`).start();
      try {
        const url = await downloadSchema(target, options.k8sVersion);
        spinner.succeed(`Schema saved to ${target}`);
        console.log(chalk.gray(`  source: ${url}`));
      } catch (err) {
        spinner.fail('Download failed');
        throw err;
      }
    })
  );

program
  .command('doctor')
  .description('Show where the schema is loaded from and check the setup')
  .action(
    wrap(async () => {
      console.log(`k8s-wizard ${pkg.version}, Node ${process.version}`);
      const found = await findSchemaPath();
      console.log(found ? chalk.green(`✔ schema: ${found}`) : chalk.yellow('• schema: not downloaded yet (downloads automatically on first use)'));
      console.log(chalk.gray('  search order:\n' + schemaCandidates().map((c) => `    ${c}`).join('\n')));
      console.log(process.stdin.isTTY ? chalk.green('✔ interactive terminal') : chalk.yellow('• not an interactive terminal: prompts will not work'));
    })
  );

program.parseAsync().catch(handleError);
