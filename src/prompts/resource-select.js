import { select } from '@inquirer/prompts';
import { SchemaResolver } from '../schema/resolver.js';
export async function promptResourceSelect(resolver) {
    const resources = resolver.getAllResourceTypes();
    // Filter for common resources to make the list more manageable, 
    // or just show all but grouped/sorted. For now, all sorted.
    const choices = resources.map(r => ({
        name: `${r.kind} (${r.apiVersion})`,
        value: r.defName
    }));
    return await select({
        message: 'What resource type do you want to generate?',
        choices,
        pageSize: 15
    });
}
//# sourceMappingURL=resource-select.js.map