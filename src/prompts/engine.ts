import { input, confirm, select, number, checkbox } from '@inquirer/prompts';
import yaml from 'js-yaml';
import chalk from 'chalk';
import { SchemaResolver } from '../schema/resolver.js';
import { FieldClassifier, FieldTier } from '../schema/classifier.js';
import { Validators } from '../utils/validators.js';
import { getHint } from '../hints/index.js';
import { OPEN_ENUM } from '../schema/enums.js';
import { findRule, findOneOf, isRuleRequired } from './rules.js';
import fs from 'fs';
import net from 'net';
import type { FieldRule } from './rules.js';

/** Values shared across the whole wizard run, used for smart defaults. */
export interface WizardState {
  /** Kind of the resource being generated. */
  kind?: string;
  /** metadata.name of the resource being generated. */
  rootName?: string;
  /** Labels entered so far; reused as the default for selectors and template labels. */
  labels?: Record<string, string>;
}

export interface PromptContext {
  resolver: SchemaResolver;
  path: string[];
  state: WizardState;
}

const MAX_DEPTH = 14;
const SKIP = Symbol('skip');
const OTHER = Symbol('other');

/** Keys asked first inside an object, in this order. */
const FIELD_PRIORITY = ['metadata', 'name', 'namespace', 'labels', 'image', 'type', 'patchType', 'replicas', 'selector'];

/** Containers-like arrays whose items' `name` must be a DNS label. */
const DNS_LABEL_PARENTS = new Set(['containers', 'initContainers', 'ephemeralContainers', 'volumes', 'volumeMounts']);

const QUANTITY_REF = 'io.k8s.apimachinery.pkg.api.resource.Quantity';
const CONTAINER_LISTS = new Set(['containers', 'initContainers', 'ephemeralContainers']);

/** First sentence of a schema description, flattened and truncated. */
export function shortDescription(desc: string | undefined, max = 80): string {
  if (!desc) return '';
  const flat = desc.replace(/\s+/g, ' ').trim();
  const firstSentence = flat.split(/(?<=\.)\s/)[0] ?? flat;
  return firstSentence.length > max ? firstSentence.slice(0, max - 1) + '…' : firstSentence;
}

/** Strips an array index: "containers[0]" -> "containers". */
function baseName(segment: string | undefined): string {
  return (segment ?? '').replace(/\[\d+\]$/, '');
}

function refName(def: any): string | undefined {
  return typeof def?.$ref === 'string' ? def.$ref.replace('#/definitions/', '') : undefined;
}

function isMap(def: any): boolean {
  return !!def && !!def.additionalProperties && !def.properties && (def.type === 'object' || def.type === undefined);
}

function isScalar(def: any): boolean {
  return def && ['string', 'integer', 'number', 'boolean'].includes(def.type);
}

/** Parses "a=1, b=2" into an object. Returns an error string on bad input. */
export function parseKeyValues(raw: string): Record<string, string> | string {
  const out: Record<string, string> = {};
  const trimmed = raw.trim();
  if (!trimmed) return out;
  for (const pair of trimmed.split(',')) {
    const p = pair.trim();
    if (!p) continue;
    const eq = p.indexOf('=');
    if (eq <= 0) return `"${p}" is not in key=value form`;
    out[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
  }
  return out;
}

export function formatKeyValues(obj: Record<string, string> | undefined): string {
  if (!obj) return '';
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

/** "8080" -> 8080, "http" -> "http" (IntOrString semantics). */
export function toIntOrString(raw: string): number | string {
  return /^\d+$/.test(raw) ? Number(raw) : raw;
}

const RBAC_GROUP = 'rbac.authorization.k8s.io';

/**
 * Fills in values that have exactly one correct answer but that many API server versions
 * still require (the schema marks them optional). Mutates and returns the document.
 */
export function applyImpliedDefaults(doc: any): any {
  // Names that Kubernetes derives from the spec.
  if (doc?.kind === 'APIService' && doc.spec?.version && doc.spec?.group) {
    doc.metadata = { ...doc.metadata, name: `${doc.spec.version}.${doc.spec.group}` };
  }
  if (doc?.kind === 'CustomResourceDefinition' && doc.spec?.names?.plural && doc.spec?.group) {
    doc.metadata = { ...doc.metadata, name: `${doc.spec.names.plural}.${doc.spec.group}` };
  }
  if (doc && typeof doc === 'object' && typeof doc.apiVersion === 'string' && doc.apiVersion.startsWith(`${RBAC_GROUP}/`)) {
    if (doc.roleRef && typeof doc.roleRef === 'object' && !doc.roleRef.apiGroup) {
      doc.roleRef = { apiGroup: RBAC_GROUP, ...doc.roleRef };
    }
    if (Array.isArray(doc.subjects)) {
      for (const s of doc.subjects) {
        if (s && (s.kind === 'User' || s.kind === 'Group') && !s.apiGroup) s.apiGroup = RBAC_GROUP;
      }
    }
  }
  return doc;
}

export class PromptEngine {
  constructor(private resolver: SchemaResolver) {}

  async promptResource(defName: string): Promise<any> {
    const definition = this.resolver.getDefinition(defName);
    if (!definition) {
      throw new Error(`Unknown resource definition: ${defName}`);
    }
    const gvk = definition['x-kubernetes-group-version-kind']?.[0];
    const kind = gvk?.kind || defName;

    const results: any = {};
    if (gvk) {
      results.apiVersion = `${gvk.group ? gvk.group + '/' : ''}${gvk.version}`;
      results.kind = gvk.kind;
    }

    console.log(chalk.cyan.bold(`\nConfiguring ${kind}`) + chalk.gray(results.apiVersion ? ` (${results.apiVersion})` : ''));
    const hint = getHint(kind);
    console.log(chalk.gray(`  ${hint ? hint.summary : shortDescription(definition.description, 120)}`));
    console.log(
      chalk.gray('  Tip: press ') + chalk.white('Enter') + chalk.gray(' to skip optional fields. ') +
        chalk.white('*') + chalk.gray(' marks required fields. Maps use ') + chalk.white('key=value, key2=value2') + chalk.gray('.\n')
    );

    const context: PromptContext = { resolver: this.resolver, path: [], state: gvk ? { kind: gvk.kind } : {} };
    return applyImpliedDefaults(await this.promptObject(definition, context, results));
  }

  /**
   * Prompts the fields of an object.
   * @param requireOne the object itself is required: if every answer is skipped, the user must pick
   *                   at least one optional field so the object is not empty.
   */
  async promptObject(definition: any, context: PromptContext, initialValue: any = {}, requireOne = false): Promise<any> {
    const def = this.resolver.deref(definition);
    const properties: Record<string, any> = def.properties || {};
    const required = new Set<string>(def.required || []);
    const results = { ...initialValue };

    const basicFields: string[] = [];
    const advancedFields: string[] = [];

    for (const propName of Object.keys(properties)) {
      if (propName in results) continue;
      const rule = findRule(context.state.kind, context.path, propName);
      const tier = rule?.required
        ? FieldTier.Basic
        : FieldClassifier.classify(propName, context.path, {
            required: required.has(propName),
            siblings: Object.keys(properties)
          });
      if (tier === FieldTier.Basic) basicFields.push(propName);
      else if (tier === FieldTier.Advanced) advancedFields.push(propName);
    }

    basicFields.sort((a, b) => {
      const ia = FIELD_PRIORITY.indexOf(a);
      const ib = FIELD_PRIORITY.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    if (context.path.length > 0 && (basicFields.length > 0 || advancedFields.length > 0)) {
      console.log(chalk.blue(`\n── ${context.path.join('.')} ──`));
    }

    for (const propName of basicFields) {
      const rule = findRule(context.state.kind, context.path, propName);
      if (rule?.skipIf?.(results)) continue;
      const isRequired = required.has(propName) || isRuleRequired(rule, results);
      const value = await this.promptField(propName, properties[propName], context, isRequired, rule);
      if (value !== undefined) results[propName] = value;
    }

    const where = context.path.length ? context.path.join('.') : (results.kind ?? 'root');
    const toChoices = (fields: string[]) =>
      fields.map((f) => {
        const desc = shortDescription(this.resolver.deref(properties[f])?.description, 70);
        return { name: f, value: f, ...(desc ? { description: desc } : {}) };
      });
    const isEmpty = () => Object.keys(results).length === Object.keys(initialValue).length;

    const optional = advancedFields.filter((f) => !findRule(context.state.kind, context.path, f)?.skipIf?.(results));
    if (optional.length > 0) {
      const choices = toChoices(optional);
      const picked = await checkbox<string>({
        message: chalk.yellow(`Configure more optional fields of ${where}?`) + chalk.gray(' (Enter = none)'),
        choices,
        pageSize: 12,
        loop: false
      });
      for (const propName of picked) {
        const rule = findRule(context.state.kind, context.path, propName);
        const value = await this.promptField(propName, properties[propName], context, false, rule);
        if (value !== undefined) results[propName] = value;
      }
    }

    // The server requires one of a group of fields (e.g. a PersistentVolume's volume source).
    const oneOf = findOneOf(context.state.kind, context.path);
    if (oneOf) {
      const options = oneOf.fields.filter((f) => f in properties);
      if (options.length && !options.some((f) => results[f] !== undefined)) {
        const chosen = await select<string>({
          message: chalk.yellow(`${where}: choose ${oneOf.label}`) + chalk.red('*'),
          choices: options.map((f) => {
            const desc = shortDescription(this.resolver.deref(properties[f])?.description, 70);
            return { name: f, value: f, ...(desc ? { description: desc } : {}) };
          }),
          loop: false,
          pageSize: 12
        });
        const value = await this.promptField(chosen, properties[chosen], context, true, findRule(context.state.kind, context.path, chosen));
        if (value !== undefined) results[chosen] = value;
      }
    }

    // A required object must not come out empty: make the user choose at least one field, and fill it.
    const candidates = [...optional, ...basicFields];
    if (requireOne && isEmpty() && candidates.length > 0) {
      const mustPick = await checkbox<string>({
        message: chalk.yellow(`${where} is required and cannot be empty — choose at least one field to set`),
        choices: toChoices(candidates),
        pageSize: 12,
        loop: false,
        required: true
      });
      for (const propName of mustPick) {
        const value = await this.promptField(propName, properties[propName], context, true, findRule(context.state.kind, context.path, propName));
        if (value !== undefined) results[propName] = value;
      }
    }

    return results;
  }

  async promptField(name: string, definition: any, context: PromptContext, required = false, rule?: FieldRule): Promise<any> {
    if (context.path.length >= MAX_DEPTH) {
      console.log(chalk.gray(`  (skipping ${name}: nesting too deep — edit the YAML by hand)`));
      return undefined;
    }

    const rawDef = definition;
    let def = this.resolver.deref(rawDef) ?? {};
    if (rule?.choices) def = { ...def, enum: rule.choices };
    const parent = baseName(context.path[context.path.length - 1]);
    const isRootMetadata = context.path.length === 1 && context.path[0] === 'metadata';
    // Every top-level object needs a name, even though the schema cannot express it (generateName exists).
    if (isRootMetadata && name === 'name') required = true;
    // The API server requires an image for every container (the schema leaves it optional for config tools).
    if (name === 'image' && CONTAINER_LISTS.has(parent)) required = true;
    const newContext: PromptContext = { ...context, path: [...context.path, name] };

    const hint = getHint(name);
    if (hint && !name.includes('[')) console.log(chalk.gray(`  💡 ${hint.summary}`));

    const desc = shortDescription(def.description);
    const message = `${chalk.green(name)}${required ? chalk.red('*') : ''}${desc ? ' ' + chalk.gray(desc) : ''}`;

    // ---------- int-or-string (e.g. targetPort, maxSurge) ----------
    if (def.format === 'int-or-string') {
      const raw = await input({
        message,
        validate: (v) => (required && !v.trim() ? 'This field is required' : true)
      });
      return raw.trim() ? toIntOrString(raw.trim()) : undefined;
    }

    // ---------- strings ----------
    if (def.type === 'string') {
      if (Array.isArray(def.enum) && def.enum.length > 0) {
        const choices: { name: string; value: any }[] = def.enum.map((v: string) => ({ name: v, value: v }));
        if (!required) choices.unshift({ name: chalk.gray('(skip)'), value: SKIP });
        if (def[OPEN_ENUM]) choices.push({ name: chalk.gray('Other… (type a value)'), value: OTHER });
        const picked = await select({ message, choices, loop: false, pageSize: 10 });
        if (picked === OTHER) {
          const custom = (await input({ message: `${chalk.green(name)} value`, validate: (v) => (v.trim() ? true : 'Enter a value') })).trim();
          return custom;
        }
        return picked === SKIP ? undefined : picked;
      }

      let defaultValue: string | undefined = rule?.default;
      if (name === 'name' && DNS_LABEL_PARENTS.has(parent) && parent !== 'volumeMounts') {
        defaultValue = context.state.rootName;
      }

      const isQuantity = refName(rawDef) === QUANTITY_REF;
      const allowFile = def.format === 'byte' || !!rule?.fileInput;
      const validate = (v: string): boolean | string => {
        const val = v.trim();
        if (!val) {
          if (required) return 'This field is required';
          return true;
        }
        if (isRootMetadata && name === 'name' && context.state.kind === 'IPAddress') {
          return net.isIP(val) ? true : 'An IPAddress object is named after its IP, e.g. 10.96.0.20';
        }
        if (isRootMetadata && name === 'name') return Validators.dnsName(val);
        if (allowFile && val.startsWith('@')) {
          const file = val.slice(1);
          if (!fs.existsSync(file)) return `File not found: ${file}`;
          if (rule?.validate) return rule.validate(fs.readFileSync(file, 'utf-8'));
          return true;
        }
        if (isRootMetadata && name === 'namespace') return Validators.dnsLabel(val);
        if (name === 'name' && DNS_LABEL_PARENTS.has(parent) && parent !== 'volumeMounts') return Validators.dnsLabel(val);
        if (isQuantity) return Validators.quantity(val);
        if (rule?.validate) return rule.validate(val);
        return true;
      };

      const fileMessage = allowFile ? `${message} ${chalk.gray('(or @path/to/file)')}` : message;
      let raw = (await input({ message: fileMessage, validate, ...(defaultValue ? { default: defaultValue } : {}) })).trim();
      if (!raw) return undefined;
      if (allowFile && raw.startsWith('@')) raw = fs.readFileSync(raw.slice(1), 'utf-8');

      if (isRootMetadata && name === 'name') context.state.rootName = raw;
      if (def.format === 'byte') return Buffer.from(raw, 'utf-8').toString('base64');
      return raw;
    }

    // ---------- numbers ----------
    if (def.type === 'integer' || def.type === 'number') {
      const isPort = /port$/i.test(name);
      const value = await number({
        message,
        required,
        ...(def.type === 'number' ? { step: 'any' as const } : {}),
        validate: (v: number | undefined) => {
          if (v === undefined) return required ? 'This field is required' : true;
          if (isPort) return Validators.port(v);
          if (def.type === 'integer') return Validators.integer(v);
          return true;
        }
      });
      return value ?? undefined;
    }

    // ---------- booleans ----------
    if (def.type === 'boolean') {
      if (required) return await confirm({ message, default: rule?.default === 'true' });
      const picked = await select({
        message,
        choices: [
          { name: chalk.gray('(skip)'), value: SKIP as any },
          { name: 'true', value: true },
          { name: 'false', value: false }
        ],
        loop: false
      });
      return picked === SKIP ? undefined : picked;
    }

    // ---------- maps (labels, selectors, data, resource limits, ...) ----------
    if (isMap(def)) {
      return await this.promptMap(name, def, newContext, message, required, rule);
    }

    // ---------- arrays ----------
    if (def.type === 'array') {
      return await this.promptArray(name, def, newContext, message, required, rule);
    }

    // ---------- objects ----------
    if (def.properties) {
      const nested = await this.promptObject(def, newContext, {}, required);
      if (Object.keys(nested).length > 0) return nested;
      return required ? {} : undefined;
    }

    // ---------- free-form (RawExtension, JSON, x-kubernetes-preserve-unknown-fields) ----------
    // An object without declared fields (RawExtension, marker objects like `basic: {}`) must be a mapping.
    const wantsObject = def.type === 'object';
    const help = wantsObject
      ? required
        ? '(inline YAML object, e.g. {key: value}; blank = {})'
        : '(inline YAML object, e.g. {key: value} or {}; blank to skip)'
      : '(free-form: enter YAML/JSON inline, or leave blank)';
    const raw = await input({
      message: `${message} ${chalk.gray(help)}`,
      validate: (v) => {
        if (!v.trim()) return required && !wantsObject ? 'This field is required' : true;
        try {
          const parsed = yaml.load(v);
          if (wantsObject && (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))) {
            return 'Enter a YAML object, e.g. {} or {key: value}';
          }
          return true;
        } catch (e: any) {
          return `Invalid YAML: ${e.reason || e.message}`;
        }
      }
    });
    if (!raw.trim()) return wantsObject && required ? {} : undefined;
    return yaml.load(raw);
  }

  private async promptArray(
    name: string,
    def: any,
    context: PromptContext,
    message: string,
    required: boolean,
    rule?: FieldRule
  ): Promise<any[] | undefined> {
    const itemDef = this.resolver.deref(def.items) ?? {};
    const items: any[] = [];

    // Enum lists (e.g. accessModes): pick from a checklist.
    if (itemDef.type === 'string' && Array.isArray(itemDef.enum) && itemDef.enum.length > 0) {
      const picked = await checkbox<string>({
        message,
        choices: itemDef.enum.map((v: string) => ({ name: v, value: v })),
        required,
        loop: false
      });
      return picked.length ? picked : undefined;
    }

    // Scalar lists (command, args, hosts, ...): one entry per line.
    if (isScalar(itemDef) || itemDef.format === 'int-or-string') {
      console.log(chalk.gray(`  ${chalk.green(name)}${required ? chalk.red('*') : ''}: enter one value per line, empty line to finish`));
      for (;;) {
        const raw = (
          await input({
            message: `${name}[${items.length}]`,
            validate: (v) => {
              const t = v.trim();
              if (!t) return required && items.length === 0 ? 'At least one value is required' : true;
              if ((itemDef.type === 'integer' || itemDef.type === 'number') && Number.isNaN(Number(t))) return 'Must be a number';
              if (rule?.validate) return rule.validate(t);
              return true;
            }
          })
        ).trim();
        if (!raw) break;
        if (itemDef.type === 'integer' || itemDef.type === 'number') items.push(Number(raw));
        else if (itemDef.type === 'boolean') items.push(raw === 'true');
        else if (itemDef.format === 'int-or-string') items.push(toIntOrString(raw));
        else items.push(raw);
      }
      return items.length ? items : undefined;
    }

    // Object lists (containers, ports, rules, ...).
    let attempts = 0;
    for (;;) {
      const mustAdd = required && items.length === 0 && attempts++ < 3;
      if (!mustAdd) {
        const more = await confirm({
          message: items.length === 0 ? `Add an item to ${chalk.green(name)}?` : `Add another item to ${chalk.green(name)}?`,
          default: false
        });
        if (!more) break;
      }
      const itemContext: PromptContext = { ...context, path: [...context.path.slice(0, -1), `${name}[${items.length}]`] };
      const item = itemDef.properties
        ? await this.promptObject(itemDef, itemContext, {}, mustAdd)
        : await this.promptField(`${name}[${items.length}]`, def.items, { ...context, path: context.path.slice(0, -1) }, mustAdd);
      if (item === undefined) {
        if (mustAdd) continue;
        break;
      }
      if (typeof item !== 'object' || item === null) {
        items.push(item);
        continue;
      }
      if (Object.keys(item).length > 0) items.push(item);
      else if (mustAdd) console.log(chalk.yellow(`  ${name} needs at least one item with some values.`));
      else {
        console.log(chalk.gray(`  (empty item not added to ${name})`));
        break;
      }
    }
    return items.length ? items : undefined;
  }

  private async promptMap(
    name: string,
    def: any,
    context: PromptContext,
    message: string,
    required: boolean,
    rule?: FieldRule
  ): Promise<Record<string, any> | undefined> {
    const valueRaw = def.additionalProperties;
    const valueDef = this.resolver.deref(valueRaw) ?? {};
    const isLabelMap = name === 'labels' || name === 'matchLabels' || name === 'selector' || name === 'nodeSelector';
    const isQuantityMap = refName(valueRaw) === QUANTITY_REF;

    // Scalar values: a single "k=v, k2=v2" line.
    if (isScalar(valueDef) || isQuantityMap || valueDef.format === 'int-or-string') {
      let defaultValue: string | undefined;
      if (isLabelMap && name !== 'nodeSelector') {
        const suggestion = context.state.labels ?? (context.state.rootName ? { app: context.state.rootName } : undefined);
        defaultValue = formatKeyValues(suggestion) || undefined;
      }
      let example = '';
      if (rule?.example) example = ` e.g. ${rule.example}`;
      else if (isQuantityMap) example = ' e.g. cpu=250m, memory=128Mi';
      else if (valueDef.format === 'byte') example = ' (values are base64-encoded for you; key=@file reads a file)';

      const raw = await input({
        message: `${message}${example ? chalk.gray(example) : ''}`,
        ...(defaultValue ? { default: defaultValue } : {}),
        validate: (v) => {
          const parsed = parseKeyValues(v);
          if (typeof parsed === 'string') return parsed;
          if (Object.keys(parsed).length === 0) return required ? 'This field is required' : true;
          if (rule?.validate) {
            const rr = rule.validate(v);
            if (rr !== true) return rr;
          }
          for (const [k, val] of Object.entries(parsed)) {
            if (isLabelMap) {
              const kr = Validators.labelKey(k);
              if (kr !== true) return kr;
              const vr = Validators.labelValue(val);
              if (vr !== true) return vr;
            }
            if (isQuantityMap) {
              const qr = Validators.quantity(val);
              if (qr !== true) return `${k}: ${qr}`;
            }
            if (valueDef.format === 'byte' && val.startsWith('@') && !fs.existsSync(val.slice(1))) {
              return `${k}: file not found: ${val.slice(1)}`;
            }
            if ((valueDef.type === 'integer' || valueDef.type === 'number') && Number.isNaN(Number(val))) {
              return `${k}: value must be a number`;
            }
          }
          return true;
        }
      });

      const parsed = parseKeyValues(raw);
      if (typeof parsed === 'string' || Object.keys(parsed).length === 0) return undefined;

      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (valueDef.type === 'integer' || valueDef.type === 'number') out[k] = Number(v);
        else if (valueDef.type === 'boolean') out[k] = v === 'true';
        else if (valueDef.format === 'byte') {
          const content = v.startsWith('@') ? fs.readFileSync(v.slice(1)) : Buffer.from(v, 'utf-8');
          out[k] = content.toString('base64');
        }
        else out[k] = v;
      }

      if (isLabelMap && name !== 'nodeSelector') context.state.labels = { ...out };
      return out;
    }

    // Structured values: ask key by key.
    console.log(chalk.gray(`  ${chalk.green(name)}${required ? chalk.red('*') : ''}: a map of named entries — empty key to finish`));
    const out: Record<string, any> = {};
    for (;;) {
      const key = (await input({ message: `${name} key` })).trim();
      if (!key) break;
      // A key without a value is meaningless: once a key is entered, its value is required.
      const value = await this.promptField(key, valueRaw, context, true);
      if (value !== undefined) out[key] = value;
    }
    return Object.keys(out).length ? out : undefined;
  }
}
