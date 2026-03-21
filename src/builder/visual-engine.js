import readline from 'readline';
import chalk from 'chalk';
import { highlight } from 'cli-highlight';
import { TuiLayout } from '../utils/tui-layout.js';
import { YamlBuilder } from './yaml-builder.js';
import { SchemaResolver } from '../schema/resolver.js';
export class VisualEngine {
    resolver;
    data = {};
    cursorY = 0;
    flatFields = [];
    terminalHeight = process.stdout.rows || 24;
    terminalWidth = process.stdout.columns || 80;
    constructor(resolver, initialData = {}) {
        this.resolver = resolver;
        this.data = initialData;
        this.refreshFlatFields();
    }
    async start() {
        TuiLayout.enterAlternateScreen();
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
            terminal: true
        });
        readline.emitKeypressEvents(process.stdin, rl);
        if (process.stdin.isTTY) {
            process.stdin.setRawMode(true);
        }
        this.render();
        return new Promise((resolve) => {
            const onKeypress = async (str, key) => {
                if (!key)
                    return;
                if (key.ctrl && key.name === 'c') {
                    process.stdin.setRawMode(false);
                    TuiLayout.exitAlternateScreen();
                    rl.close();
                    resolve(this.data);
                    return;
                }
                if (key.name === 'up') {
                    if (this.cursorY > 0)
                        this.cursorY--;
                }
                else if (key.name === 'down') {
                    if (this.cursorY < this.flatFields.length - 1)
                        this.cursorY++;
                }
                else if (key.name === 'return') {
                    await this.editField(rl);
                }
                else if (key.name === 's' || key.name === 'S') {
                    // Save and exit
                    process.stdin.setRawMode(false);
                    TuiLayout.exitAlternateScreen();
                    rl.close();
                    resolve(this.data);
                    return;
                }
                this.render();
            };
            process.stdin.on('keypress', onKeypress);
        });
    }
    refreshFlatFields() {
        this.flatFields = [];
        const walk = (obj, path) => {
            for (const key in obj) {
                const val = obj[key];
                const newPath = [...path, key];
                if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
                    this.flatFields.push({ path: newPath, label: key, value: '{...}', type: 'object' });
                    walk(val, newPath);
                }
                else {
                    this.flatFields.push({ path: newPath, label: key, value: val, type: typeof val });
                }
            }
        };
        walk(this.data, []);
        // Add an "Add Field" option
        this.flatFields.push({ path: [], label: chalk.green('+ Add Field'), value: '', type: 'action' });
    }
    async editField(rl) {
        const field = this.flatFields[this.cursorY];
        if (!field || field.type === 'action') {
            // Logic for adding field would go here
            return;
        }
        // Temporary exit raw mode to use readline for input
        process.stdin.setRawMode(false);
        process.stdout.write('\x1b[?25h'); // show cursor
        const newValue = await new Promise((res) => {
            rl.question(chalk.yellow(`\nNew value for ${field.path.join('.')}: `), (answer) => {
                res(answer);
            });
        });
        process.stdout.write('\x1b[?25l'); // hide cursor
        process.stdin.setRawMode(true);
        // Update data
        let curr = this.data;
        for (let i = 0; i < field.path.length - 1; i++) {
            const key = field.path[i];
            if (key)
                curr = curr[key];
        }
        const lastKey = field.path[field.path.length - 1];
        if (lastKey) {
            // Try to parse as number or boolean
            if (newValue === 'true')
                curr[lastKey] = true;
            else if (newValue === 'false')
                curr[lastKey] = false;
            else if (!isNaN(Number(newValue)) && newValue !== '')
                curr[lastKey] = Number(newValue);
            else
                curr[lastKey] = newValue;
        }
        this.refreshFlatFields();
    }
    render() {
        this.terminalHeight = process.stdout.rows || 24;
        this.terminalWidth = process.stdout.columns || 80;
        const L = 32;
        const contentHeight = Math.max(0, this.terminalHeight - 6);
        const leftLines = [];
        for (let i = 0; i < contentHeight; i++) {
            const field = this.flatFields[i];
            if (field) {
                const isHover = this.cursorY === i;
                const indent = ' '.repeat((field.path.length - 1) * 2);
                let line = `${indent}${field.label}: ${chalk.gray(field.value)}`;
                if (isHover)
                    line = chalk.bgBlue.white(line.padEnd(L));
                leftLines.push(line);
            }
            else {
                leftLines.push('');
            }
        }
        const yaml = YamlBuilder.build(this.data);
        const rightLines = highlight(yaml, { language: 'yaml' }).split('\n');
        TuiLayout.renderSplit({
            title: 'k8s-wizard — visual builder',
            leftWidth: L,
            terminalHeight: this.terminalHeight,
            terminalWidth: this.terminalWidth
        }, leftLines, rightLines, ' ↑↓: Navigate · Enter: Edit · S: Finish & Save', ` Fields: ${this.flatFields.length - 1} `);
    }
}
//# sourceMappingURL=visual-engine.js.map