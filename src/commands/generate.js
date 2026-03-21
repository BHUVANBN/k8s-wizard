import { loadSchema } from '../schema/loader.js';
import { SchemaResolver } from '../schema/resolver.js';
import { promptResourceSelect } from '../prompts/resource-select.js';
import { PromptEngine } from '../prompts/engine.js';
import { YamlBuilder } from '../builder/yaml-builder.js';
import { previewYaml } from '../output/preview.js';
import { writeYaml } from '../output/writer.js';
import { VisualEngine } from '../builder/visual-engine.js';
import { confirm } from '@inquirer/prompts';
import ora from 'ora';
import chalk from 'chalk';
export async function generateAction(resourceDefName) {
    const spinner = ora('Loading Kubernetes schema...').start();
    try {
        const schemaData = await loadSchema();
        const resolver = new SchemaResolver(schemaData);
        spinner.succeed('Kubernetes schema loaded');
        let defName = resourceDefName;
        if (!defName) {
            defName = await promptResourceSelect(resolver);
        }
        else {
            // If it's a short name like 'Deployment', find the full definition
            const fullDef = resolver.findResourceDefinition(defName, 'apps/v1') ||
                resolver.findResourceDefinition(defName, 'v1') ||
                defName;
            defName = fullDef;
            console.log(chalk.yellow(`\nPre-selected resource: ${defName}`));
        }
        const engine = new PromptEngine(resolver);
        const answers = await engine.promptResource(defName);
        const yamlContent = YamlBuilder.build(answers);
        previewYaml(yamlContent);
        const wantVisual = await confirm({ message: 'Launch Visual Builder for final adjustments?', default: false });
        let finalAnswers = answers;
        if (wantVisual) {
            const visualEngine = new VisualEngine(resolver, answers);
            finalAnswers = await visualEngine.start();
        }
        const finalYaml = YamlBuilder.build(finalAnswers);
        if (wantVisual)
            previewYaml(finalYaml);
        const resourceName = finalAnswers.metadata?.name || 'resource';
        await writeYaml(finalYaml, `${resourceName.toLowerCase()}.yaml`);
    }
    catch (error) {
        spinner.fail('Error in generation process');
        console.error(chalk.red(error.message));
        process.exit(1);
    }
}
//# sourceMappingURL=generate.js.map