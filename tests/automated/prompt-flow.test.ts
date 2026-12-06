import { describe, it, expect, vi, beforeEach } from 'vitest';
import { stripAnsi, hasSchema } from '../helpers.js';

/**
 * Scripted answers for @inquirer/prompts. Each rule matches a prompt by type and message;
 * anything unmatched gets the "press Enter" answer (default value / skip / no).
 */
type Rule = { type: string; match: RegExp; value: any; times?: number };
let rules: Rule[] = [];
const asked: string[] = [];

function respond(type: string, config: any) {
  const message = stripAnsi(String(config.message));
  asked.push(`${type}: ${message}`);
  const rule = rules.find((r) => r.type === type && r.match.test(message) && (r.times ?? 1) > 0);
  if (rule) {
    rule.times = (rule.times ?? 1) - 1;
    return Promise.resolve(rule.value);
  }
  switch (type) {
    case 'input':
      return Promise.resolve(config.default ?? '');
    case 'number':
      return Promise.resolve(config.default);
    case 'confirm':
      return Promise.resolve(config.default ?? false);
    case 'checkbox':
      return Promise.resolve([]);
    case 'select':
      return Promise.resolve(config.choices[0].value); // "(skip)" for optional fields
    default:
      throw new Error(`unexpected prompt ${type}`);
  }
}

vi.mock('@inquirer/prompts', () => ({
  input: (c: any) => respond('input', c),
  number: (c: any) => respond('number', c),
  confirm: (c: any) => respond('confirm', c),
  select: (c: any) => respond('select', c),
  checkbox: (c: any) => respond('checkbox', c),
  search: (c: any) => respond('search', c),
  Separator: class {}
}));

const { PromptEngine } = await import('../../src/prompts/engine.js');
const { SchemaResolver } = await import('../../src/schema/resolver.js');
const { loadSchema } = await import('../../src/schema/loader.js');
const { YamlBuilder } = await import('../../src/builder/yaml-builder.js');

describe.skipIf(!hasSchema)('Prompt engine against the real schema', () => {
  beforeEach(() => {
    rules = [];
    asked.length = 0;
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  const engine = async () => new PromptEngine(new SchemaResolver(await loadSchema({ autoDownload: false })));

  it('produces a valid Deployment by just answering the basics', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'web' },
      { type: 'input', match: /^image/, value: 'nginx:1.27' },
      { type: 'number', match: /^replicas/, value: 3 },
      { type: 'confirm', match: /Add an item to ports/, value: true },
      { type: 'number', match: /^containerPort/, value: 8080 }
    ];
    const result = await (await engine()).promptResource('io.k8s.api.apps.v1.Deployment');

    expect(result.apiVersion).toBe('apps/v1');
    expect(result.kind).toBe('Deployment');
    expect(result.metadata).toEqual({ name: 'web', labels: { app: 'web' } });
    expect(result.spec.replicas).toBe(3);
    // Selector and pod template labels default to the same labels, so they always match.
    expect(result.spec.selector.matchLabels).toEqual({ app: 'web' });
    expect(result.spec.template.metadata.labels).toEqual({ app: 'web' });
    expect(result.spec.template.spec.containers).toEqual([
      { name: 'web', image: 'nginx:1.27', ports: [{ containerPort: 8080 }] }
    ]);
    // Nothing read-only or empty leaks into the output.
    expect(result.status).toBeUndefined();
    expect(YamlBuilder.build(result)).not.toMatch(/: ""|: false|\{\}/);
    expect(asked.some((a) => a.includes('optional fields of spec.template.spec.resources'))).toBe(false);
    // No blocking hint menus.
    expect(asked.some((a) => a.includes('Hint options'))).toBe(false);
  });

  it('asks required fields even when optional ones are skipped (Pod containers)', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'debug' },
      { type: 'input', match: /^image/, value: 'busybox' }
    ];
    const result = await (await engine()).promptResource('io.k8s.api.core.v1.Pod');
    expect(result.spec.containers[0]).toEqual({ name: 'debug', image: 'busybox' });
  });

  it('turns numeric targetPort into an integer and keeps named ports as strings', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'api' },
      { type: 'confirm', match: /Add an item to ports/, value: true },
      { type: 'confirm', match: /Add another item to ports/, value: true },
      { type: 'number', match: /^port\*/, value: 80, times: 1 },
      { type: 'input', match: /^targetPort/, value: '8080', times: 1 },
      { type: 'number', match: /^port\*/, value: 443, times: 1 },
      { type: 'input', match: /^targetPort/, value: 'https', times: 1 }
    ];
    const result = await (await engine()).promptResource('io.k8s.api.core.v1.Service');
    expect(result.spec.ports).toEqual([
      { port: 80, targetPort: 8080 },
      { port: 443, targetPort: 'https' }
    ]);
    expect(result.spec.selector).toEqual({ app: 'api' });
  });

  it('base64-encodes Secret data and accepts plain ConfigMap data', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'creds' },
      { type: 'input', match: /^data/, value: 'password=s3cret' }
    ];
    const secret = await (await engine()).promptResource('io.k8s.api.core.v1.Secret');
    expect(secret.data).toEqual({ password: Buffer.from('s3cret').toString('base64') });

    rules = [
      { type: 'input', match: /^name\*/, value: 'settings' },
      { type: 'input', match: /^data/, value: 'LOG_LEVEL=debug, MODE=prod' }
    ];
    asked.length = 0;
    const cm = await (await engine()).promptResource('io.k8s.api.core.v1.ConfigMap');
    expect(cm.data).toEqual({ LOG_LEVEL: 'debug', MODE: 'prod' });
    // The object is named before its content is asked for.
    expect(asked.findIndex((a) => a.startsWith('input: name*'))).toBeLessThan(asked.findIndex((a) => a.startsWith('input: data')));
  });

  it('lets users opt into optional fields with one checklist per object', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'web' }, // metadata.name
      { type: 'input', match: /^name\*/, value: 'web' }, // container name
      { type: 'input', match: /^image/, value: 'nginx' },
      { type: 'checkbox', match: /optional fields of spec\.template\.spec\.containers\[0\]\?/, value: ['env'] },
      { type: 'confirm', match: /Add an item to env/, value: true },
      { type: 'input', match: /^name\*/, value: 'LOG_LEVEL' }, // env var names are not DNS names
      { type: 'input', match: /^value/, value: 'debug' }
    ];
    const result = await (await engine()).promptResource('io.k8s.api.apps.v1.Deployment');
    expect(result.spec.template.spec.containers[0].env).toEqual([{ name: 'LOG_LEVEL', value: 'debug' }]);
  });
});

describe.skipIf(!hasSchema)('Pick lists for fixed choices', () => {
  it('offers Service types as a list (the schema itself has no enums)', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    asked.length = 0;
    rules = [
      { type: 'input', match: /^name\*/, value: 'api' },
      { type: 'select', match: /^type/, value: 'NodePort' }
    ];
    const engine = new PromptEngine(new SchemaResolver(await loadSchema({ autoDownload: false })));
    const result = await engine.promptResource('io.k8s.api.core.v1.Service');
    expect(asked.some((a) => a.startsWith('select: type'))).toBe(true);
    expect(result.spec.type).toBe('NodePort');
  });
});

describe.skipIf(!hasSchema)('Server rules drive the questions', () => {
  const run = async (def: string) => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    asked.length = 0;
    return new PromptEngine(new SchemaResolver(await loadSchema({ autoDownload: false }))).promptResource(def);
  };

  it('asks a Job restart policy, offering only Never/OnFailure', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'migrate' },
      { type: 'input', match: /^image/, value: 'busybox' },
      { type: 'select', match: /^restartPolicy\*/, value: 'OnFailure' }
    ];
    const job = await run('io.k8s.api.batch.v1.Job');
    expect(job.spec.template.spec.restartPolicy).toBe('OnFailure');
  });

  it('asks externalName instead of ports and selector for ExternalName Services', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'db' },
      { type: 'select', match: /^type/, value: 'ExternalName' },
      { type: 'input', match: /^externalName\*/, value: 'db.example.com' }
    ];
    const svc = await run('io.k8s.api.core.v1.Service');
    expect(svc.spec).toEqual({ type: 'ExternalName', externalName: 'db.example.com' });
    expect(asked.some((a) => /Add an item to ports|^input: selector/.test(a))).toBe(false);
  });

  it('requires a storage size for PersistentVolumeClaims', async () => {
    rules = [
      { type: 'input', match: /^name\*/, value: 'data' },
      { type: 'checkbox', match: /^accessModes\*/, value: ['ReadWriteOnce'] },
      { type: 'input', match: /^requests\*/, value: 'storage=5Gi' }
    ];
    const pvc = await run('io.k8s.api.core.v1.PersistentVolumeClaim');
    expect(pvc.spec.accessModes).toEqual(['ReadWriteOnce']);
    expect(pvc.spec.resources.requests).toEqual({ storage: '5Gi' });
  });
});
