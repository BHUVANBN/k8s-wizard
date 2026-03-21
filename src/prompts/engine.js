import { input, confirm, select, number } from '@inquirer/prompts';
import { SchemaResolver } from '../schema/resolver.js';
import { FieldClassifier, FieldTier } from '../schema/classifier.js';
import { Validators } from '../utils/validators.js';
import { getHint } from '../hints/index.js';
import chalk from 'chalk';
export class PromptEngine {
    resolver;
    constructor(resolver) {
        this.resolver = resolver;
    }
    async promptResource(defName) {
        const definition = this.resolver.getDefinition(defName);
        const kind = definition['x-kubernetes-group-version-kind']?.[0]?.kind || defName;
        console.log(chalk.cyan(`\nConfiguring ${kind}`));
        // Show resource hint if available
        await this.maybeShowHint(kind, definition.description);
        // Add default apiVersion and kind as they are usually fixed for a selection
        const gvk = definition['x-kubernetes-group-version-kind']?.[0];
        const results = {};
        if (gvk) {
            results.apiVersion = `${gvk.group ? gvk.group + '/' : ''}${gvk.version}`;
            results.kind = gvk.kind;
        }
        const context = {
            resolver: this.resolver,
            path: [],
            showAdvanced: false,
            rootData: results
        };
        return await this.promptObject(definition, context, results);
    }
    async promptObject(definition, context, initialValue = {}) {
        const properties = definition.properties || {};
        const results = { ...initialValue };
        // Group properties by tier
        const basicFields = [];
        const advancedFields = [];
        for (const propName in properties) {
            // Skip fixed fields we already have
            if (propName in results)
                continue;
            const tier = FieldClassifier.classify(propName, context.path);
            if (tier === FieldTier.Basic) {
                basicFields.push(propName);
            }
            else {
                advancedFields.push(propName);
            }
        }
        // Prompt basic fields
        for (const propName of basicFields) {
            const propDef = properties[propName];
            const value = await this.promptField(propName, propDef, context);
            if (value !== undefined) {
                results[propName] = value;
            }
        }
        // Prompt for advanced fields if any exist
        if (advancedFields.length > 0 && !context.showAdvanced) {
            const wantAdvanced = await confirm({
                message: chalk.yellow(`Configure advanced options for ${context.path.join('.') || 'root'}?`),
                default: false
            });
            if (wantAdvanced) {
                context.showAdvanced = true;
            }
        }
        if (context.showAdvanced) {
            for (const propName of advancedFields) {
                const propDef = properties[propName];
                const value = await this.promptField(propName, propDef, context);
                if (value !== undefined) {
                    results[propName] = value;
                }
            }
        }
        return results;
    }
    async promptField(name, definition, context) {
        let currentDef = definition;
        // Resolve $ref if present
        if (currentDef.$ref) {
            currentDef = context.resolver.resolve(currentDef.$ref);
        }
        const description = currentDef.description || name;
        const message = `${chalk.green(name)}: ${chalk.gray(description.split('.')[0])}`;
        const newPath = [...context.path, name];
        const newContext = { ...context, path: newPath };
        // Show field hint if available
        await this.maybeShowHint(name, currentDef.description);
        // Handle types
        if (currentDef.type === 'string') {
            if (currentDef.enum) {
                return await select({
                    message,
                    choices: currentDef.enum.map((v) => ({ name: v, value: v }))
                });
            }
            let validate = () => true;
            if (name === 'name' || name === 'namespace')
                validate = Validators.dnsName;
            let defaultValue = '';
            if (name === 'app' && context.path.includes('labels')) {
                defaultValue = this.getMetadataName(context) || '';
            }
            return await input({ message, default: defaultValue, validate });
        }
        if (currentDef.type === 'integer' || currentDef.type === 'number') {
            let validate = () => true;
            if (name.toLowerCase().includes('port'))
                validate = (v) => Validators.port(Number(v));
            else
                validate = (v) => Validators.integer(v);
            return await number({ message, validate });
        }
        if (currentDef.type === 'boolean') {
            return await confirm({ message, default: false });
        }
        if (currentDef.type === 'array') {
            const items = [];
            let addAnother = await confirm({ message: `Add item to ${name}?`, default: false });
            while (addAnother) {
                const item = await this.promptField(`${name}[${items.length}]`, currentDef.items, newContext);
                if (item !== undefined) {
                    items.push(item);
                }
                addAnother = await confirm({ message: `Add another item to ${name}?`, default: false });
            }
            return items.length > 0 ? items : undefined;
        }
        if (currentDef.type === 'object' || currentDef.properties) {
            const nested = await this.promptObject(currentDef, newContext);
            return Object.keys(nested).length > 0 ? nested : undefined;
        }
        // Default or unknown type (often these are objects with $ref that we already resolved or need to)
        if (!currentDef.type && currentDef.properties) {
            const nested = await this.promptObject(currentDef, newContext);
            return Object.keys(nested).length > 0 ? nested : undefined;
        }
        return undefined;
    }
    async maybeShowHint(key, schemaDescription) {
        const hint = getHint(key);
        if (!hint && !schemaDescription)
            return;
        const summary = hint ? hint.summary : (schemaDescription ? schemaDescription.split('.')[0] + '.' : 'No summary available.');
        const details = hint ? hint.details : (schemaDescription || 'No detailed information available.');
        console.log(chalk.blue('\n─────────────────── 💡 Inline Hint ───────────────────'));
        console.log(`  ${summary}`);
        const action = await select({
            message: 'Hint options:',
            choices: [
                { name: '▸ Skip and continue →', value: 'skip' },
                { name: '▸ Learn more [ expand ]', value: 'expand' }
            ]
        });
        if (action === 'expand') {
            console.log(chalk.gray(`\n  ${details}`));
            await confirm({ message: 'Continue?', default: true });
        }
        console.log(chalk.blue('──────────────────────────────────────────────────────\n'));
    }
    getMetadataName(context) {
        return context.rootData?.metadata?.name;
    }
}
//# sourceMappingURL=engine.js.map