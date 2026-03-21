import fs from 'fs/promises';
import { input, confirm } from '@inquirer/prompts';
import chalk from 'chalk';
import path from 'path';
export async function writeYaml(yamlContent, defaultFilename = 'output.yaml') {
    const shouldSave = await confirm({
        message: 'Save to file?',
        default: true
    });
    if (shouldSave) {
        const filename = await input({
            message: 'Output filename:',
            default: defaultFilename
        });
        const absolutePath = path.isAbsolute(filename)
            ? filename
            : path.join(process.cwd(), filename);
        await fs.writeFile(absolutePath, yamlContent, 'utf-8');
        console.log(chalk.green(`\n✔ Written to ${absolutePath}`));
    }
}
//# sourceMappingURL=writer.js.map