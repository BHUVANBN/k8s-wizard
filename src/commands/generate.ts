import { select } from '@inquirer/prompts';
import chalk from 'chalk';
import { promptResourceSelect } from '../prompts/resource-select.js';
import { PromptEngine } from '../prompts/engine.js';
import { YamlBuilder } from '../builder/yaml-builder.js';
import { previewYaml } from '../output/preview.js';
import { writeYaml, writeYamlFile, safeFileStem } from '../output/writer.js';
import { VisualEngine } from '../builder/visual-engine.js';
import { requireInteractive } from '../utils/terminal.js';
import type { SchemaResolver } from '../schema/resolver.js';
import { NON_MANIFEST_KINDS } from '../schema/resolver.js';
import { loadResolver } from './shared.js';
import { ManifestValidator } from '../schema/validator.js';

export interface GenerateOptions {
  /** Write to this file without asking. */
  output?: string;
}

export class UnknownResourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnknownResourceError';
  }
}

/** Edit distance, used to suggest kinds for typos ("Deploymnt" -> "Deployment"). */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

/** Resolves a user-supplied resource name, with a helpful error listing close matches. */
export function resolveResourceOrThrow(resolver: SchemaResolver, name: string): string {
  const defName = resolver.findResourceByName(name);
  if (defName) return defName;

  const needle = name.split('@')[0]!.toLowerCase();
  const special = Object.keys(NON_MANIFEST_KINDS).find((k) => k.toLowerCase() === needle);
  if (special) {
    throw new UnknownResourceError(`${special} is ${NON_MANIFEST_KINDS[special]}, so there is no manifest to generate.`);
  }
  const similar = [...new Set(
    resolver
      .getAllResourceTypes()
      .filter((r) => {
        if (!r.preferred) return false;
        const kind = r.kind.toLowerCase();
        return kind.includes(needle) || needle.includes(kind) || editDistance(kind, needle) <= Math.max(2, Math.floor(needle.length / 4));
      })
      .map((r) => r.kind)
  )].slice(0, 8);

  let msg = `Unknown resource "${name}".`;
  if (similar.length) msg += ` Did you mean: ${similar.join(', ')}?`;
  msg +=
    '\n  Only built-in Kubernetes resources are supported. Add-ons such as Gateway API, cert-manager or\n' +
    '  Prometheus resources are CustomResourceDefinitions and are not part of the core schema.\n' +
    '  Run "k8s-wizard generate" without --resource to browse everything available.';
  throw new UnknownResourceError(msg);
}

export async function generateAction(resourceName?: string, options: GenerateOptions = {}) {
  const resolver = await loadResolver();
  // Validate the requested resource first so typos are reported even outside a terminal.
  const requested = resourceName ? resolveResourceOrThrow(resolver, resourceName) : undefined;
  requireInteractive('The generate command');
  const defName = requested ?? (await promptResourceSelect(resolver));

  const engine = new PromptEngine(resolver);
  const validator = new ManifestValidator(resolver);
  let answers = await engine.promptResource(defName);

  for (;;) {
    const yamlContent = YamlBuilder.build(answers);
    previewYaml(yamlContent);

    const issues = validator.validateObject(answers);
    if (issues.length) {
      console.log(chalk.yellow(`⚠ ${issues.length} problem${issues.length > 1 ? 's' : ''} the API server would likely reject:`));
      for (const i of issues) console.log(chalk.yellow(`  • ${i.path || '(root)'}: ${i.message}`));
      console.log(chalk.gray('  Fix them in the visual builder, or save and edit the file.\n'));
    } else {
      console.log(chalk.green('✔ Passes schema validation\n'));
    }

    const next = await select({
      message: 'What next?',
      choices: [
        { name: 'Save', value: 'save' },
        { name: 'Edit in the visual builder', value: 'edit' },
        { name: 'Discard', value: 'discard' }
      ]
    });

    if (next === 'discard') {
      console.log(chalk.gray('Discarded.'));
      return;
    }

    if (next === 'edit') {
      answers = await new VisualEngine(resolver, answers).start();
      continue;
    }

    const stem = safeFileStem(answers.metadata?.name || 'resource');
    const kind = String(answers.kind || 'resource').toLowerCase();
    if (options.output) {
      const written = await writeYamlFile(yamlContent, options.output);
      console.log(chalk.green(`\n✔ Written to ${written}`));
    } else {
      await writeYaml(yamlContent, `${stem}-${kind}.yaml`, { skipConfirm: true });
    }
    return;
  }
}
