import { input, confirm, select } from '@inquirer/prompts';
import { loadSchema } from '../schema/loader.js';
import { SchemaResolver } from '../schema/resolver.js';
import { YamlBuilder } from '../builder/yaml-builder.js';
import { previewYaml } from '../output/preview.js';
import { writeYaml } from '../output/writer.js';
import chalk from 'chalk';
import ora from 'ora';
export async function stackAction() {
    console.log(chalk.bold.cyan('\n🚀 Kubernetes Workload Stack Wizard'));
    console.log(chalk.gray('This wizard will generate a linked Deployment and Service.\n'));
    const name = await input({
        message: 'What is the base name for this stack?',
        default: 'web-app',
        validate: (v) => v.length > 0 || 'Name is required'
    });
    const image = await input({
        message: 'What container image should it use?',
        default: 'nginx:latest'
    });
    const port = await input({
        message: 'What port does the application listen on?',
        default: '80',
        validate: (v) => !isNaN(Number(v)) || 'Must be a number'
    });
    const replicas = await input({
        message: 'How many replicas?',
        default: '3',
        validate: (v) => !isNaN(Number(v)) || 'Must be a number'
    });
    const spinner = ora('Generating stack manifests...').start();
    try {
        const schemaData = await loadSchema();
        const resolver = new SchemaResolver(schemaData);
        // 1. Build Deployment
        const deployment = {
            apiVersion: 'apps/v1',
            kind: 'Deployment',
            metadata: {
                name: name,
                labels: { app: name }
            },
            spec: {
                replicas: Number(replicas),
                selector: {
                    matchLabels: { app: name }
                },
                template: {
                    metadata: {
                        labels: { app: name }
                    },
                    spec: {
                        containers: [
                            {
                                name: 'main',
                                image: image,
                                ports: [{ containerPort: Number(port) }]
                            }
                        ]
                    }
                }
            }
        };
        // 2. Build Service
        const service = {
            apiVersion: 'v1',
            kind: 'Service',
            metadata: {
                name: name,
                labels: { app: name }
            },
            spec: {
                type: 'ClusterIP',
                selector: { app: name },
                ports: [
                    {
                        port: Number(port),
                        targetPort: Number(port),
                        protocol: 'TCP'
                    }
                ]
            }
        };
        spinner.succeed('Stack manifests generated');
        const deploymentYaml = YamlBuilder.build(deployment);
        const serviceYaml = YamlBuilder.build(service);
        const combinedYaml = `${deploymentYaml}\n---\n${serviceYaml}`;
        previewYaml(combinedYaml);
        const save = await confirm({ message: 'Save this stack to a file?', default: true });
        if (save) {
            await writeYaml(combinedYaml, `${name}-stack.yaml`);
            console.log(chalk.green(`\n✅ Stack saved to ${name}-stack.yaml`));
        }
    }
    catch (error) {
        spinner.fail('Failed to generate stack');
        console.error(chalk.red(error.message));
    }
}
//# sourceMappingURL=stack.js.map