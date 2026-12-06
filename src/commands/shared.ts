import ora from 'ora';
import { loadSchema } from '../schema/loader.js';
import { SchemaResolver } from '../schema/resolver.js';

/** Loads the schema with a spinner (downloading it on first use) and returns a resolver. */
export async function loadResolver(): Promise<SchemaResolver> {
  const spinner = ora('Loading Kubernetes schema...').start();
  try {
    const schema = await loadSchema({
      onDownload: (target) => {
        spinner.text = `First run: downloading the Kubernetes schema (~4 MB) to ${target}...`;
      }
    });
    spinner.succeed('Kubernetes schema loaded');
    return new SchemaResolver(schema);
  } catch (err) {
    spinner.fail('Could not load the Kubernetes schema');
    throw err;
  }
}
