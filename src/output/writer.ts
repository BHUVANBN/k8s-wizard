import fs from 'fs/promises';
import { input, confirm } from '@inquirer/prompts';
import chalk from 'chalk';
import path from 'path';

/** Turns any string into a safe file name stem: "My App!" -> "my-app". */
export function safeFileStem(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'resource'
  );
}

async function fileExists(p: string): Promise<boolean> {
  return fs.access(p).then(() => true, () => false);
}

/** Writes YAML to `target` without prompting. Creates parent directories. Returns the absolute path. */
export async function writeYamlFile(yamlContent: string, target: string): Promise<string> {
  const absolutePath = path.resolve(process.cwd(), target);
  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, yamlContent.endsWith('\n') ? yamlContent : yamlContent + '\n', 'utf-8');
  return absolutePath;
}

export interface WriteOptions {
  /** Skip the "Save to file?" question (the caller already asked). */
  skipConfirm?: boolean;
}

/**
 * Interactively saves YAML. Asks whether to save, for a filename, and before overwriting.
 * Returns the absolute path written, or undefined when the user chose not to save.
 */
export async function writeYaml(
  yamlContent: string,
  defaultFilename: string = 'output.yaml',
  options: WriteOptions = {}
): Promise<string | undefined> {
  if (!options.skipConfirm) {
    const shouldSave = await confirm({ message: 'Save to file?', default: true });
    if (!shouldSave) return undefined;
  }

  for (;;) {
    const filename = (
      await input({
        message: 'Output filename:',
        default: defaultFilename,
        validate: (v) => (v.trim() ? true : 'Enter a filename')
      })
    ).trim();

    const absolutePath = path.resolve(process.cwd(), filename);
    if (await fileExists(absolutePath)) {
      const overwrite = await confirm({ message: `${filename} already exists. Overwrite it?`, default: false });
      if (!overwrite) continue;
    }

    await writeYamlFile(yamlContent, absolutePath);
    console.log(chalk.green(`\n✔ Written to ${absolutePath}`));
    console.log(chalk.gray(`  Validate it:  kubectl apply --dry-run=client -f ${filename}`));
    console.log(chalk.gray(`  Apply it:     kubectl apply -f ${filename}\n`));
    return absolutePath;
  }
}
