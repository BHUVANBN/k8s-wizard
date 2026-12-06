import fs from 'fs/promises';
import chalk from 'chalk';
import { ManifestValidator, formatIssues } from '../schema/validator.js';
import { loadResolver } from './shared.js';

/** Validates YAML files offline against the schema. Sets a non-zero exit code when any file has issues. */
export async function validateAction(files: string[]) {
  const resolver = await loadResolver();
  const validator = new ManifestValidator(resolver);
  let failed = 0;

  for (const file of files) {
    let text: string;
    try {
      text = await fs.readFile(file, 'utf-8');
    } catch (err: any) {
      console.log(chalk.red(`✖ ${file}: ${err.code === 'ENOENT' ? 'file not found' : err.message}`));
      failed++;
      continue;
    }
    const issues = validator.validateText(text);
    if (issues.length === 0) {
      console.log(chalk.green(`✔ ${file}`));
    } else {
      failed++;
      console.log(chalk.red(`✖ ${file} — ${issues.length} problem${issues.length > 1 ? 's' : ''}`));
      console.log(chalk.gray(formatIssues(file, issues).replace(/^/gm, '  ')));
    }
  }

  if (failed) {
    console.log(chalk.gray('\nNote: this is an offline schema check. Use "kubectl apply --dry-run=server -f <file>" for full server-side validation.'));
    process.exitCode = 1;
  }
}
