import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';

export interface K8sSchema {
  definitions: {
    [key: string]: any;
  };
  paths: {
    [key: string]: any;
  };
}

export async function loadSchema(): Promise<K8sSchema> {
  const schemaPath = path.join(process.cwd(), 'schema', 'k8s-swagger.json');
  try {
    const content = await fs.readFile(schemaPath, 'utf-8');
    return JSON.parse(content);
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      console.error(chalk.red('\n❌ Error: Kubernetes schema not found!'));
      console.log(chalk.yellow('   Please run "npm run fetch-schema" to download the required OpenAPI definitions.\n'));
    } else {
      console.error(chalk.red('\n❌ Error loading Kubernetes schema:'), error.message);
    }
    process.exit(1);
  }
}
