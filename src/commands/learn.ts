import chalk from 'chalk';
import { LearnEngine, findTopic } from '../learn/engine.js';
import { LearnRenderer } from '../learn/renderer.js';
import { CURRICULUM } from '../learn/curriculum.js';
import { isInteractive } from '../utils/terminal.js';
import { generateAction } from './generate.js';

export interface LearnOptions {
  topic?: string;
  list?: boolean;
}

/** Prints the curriculum tree with ids, for --list and non-interactive use. */
function printTopicList() {
  const walk = (ids: string[], depth: number) => {
    for (const id of ids) {
      const t = CURRICULUM.topics[id];
      if (!t) continue;
      console.log(`${'  '.repeat(depth)}${depth === 0 ? chalk.bold(t.title) : t.title}  ${chalk.gray(t.id)}`);
      if (t.children) walk(t.children, depth + 1);
    }
  };
  walk(CURRICULUM.root, 0);
}

export async function learnAction(options: LearnOptions = {}) {
  if (options.list) {
    printTopicList();
    return;
  }

  if (options.topic && !findTopic(options.topic)) {
    console.error(chalk.red(`Unknown topic "${options.topic}".`) + ' Available topics:\n');
    printTopicList();
    process.exitCode = 1;
    return;
  }

  // Without a terminal (pipes, CI) print the topic instead of opening the TUI.
  if (!isInteractive()) {
    const topic = options.topic ? findTopic(options.topic) : undefined;
    if (topic) LearnRenderer.renderTopic(topic);
    else printTopicList();
    return;
  }

  const engine = new LearnEngine();
  const resourceToGenerate = await engine.start(options.topic);

  if (resourceToGenerate !== undefined) {
    console.log(chalk.cyan(`\nLaunching generator for: ${resourceToGenerate}`));
    await generateAction(resourceToGenerate);
  }
}
