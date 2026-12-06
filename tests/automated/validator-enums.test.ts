import { describe, it, expect, beforeAll } from 'vitest';
import { loadSchema } from '../../src/schema/loader.js';
import { SchemaResolver } from '../../src/schema/resolver.js';
import { ManifestValidator } from '../../src/schema/validator.js';
import { KNOWN_ENUMS, OPEN_ENUM, applyKnownEnums } from '../../src/schema/enums.js';
import { hasSchema } from '../helpers.js';

describe.skipIf(!hasSchema)('Known enums and the manifest validator', () => {
  let resolver: SchemaResolver;
  let validator: ManifestValidator;
  beforeAll(async () => {
    resolver = new SchemaResolver(await loadSchema({ autoDownload: false }));
    validator = new ManifestValidator(resolver);
  });

  it('every curated enum points at a real string field of the schema', async () => {
    const schema = await loadSchema({ autoDownload: false });
    const missing: string[] = [];
    for (const key of Object.keys(KNOWN_ENUMS)) {
      const dot = key.lastIndexOf('.');
      const prop = schema.definitions[key.slice(0, dot)]?.properties?.[key.slice(dot + 1)];
      const target = prop?.type === 'array' ? prop.items : prop;
      if (!target || target.type !== 'string' || !Array.isArray(target.enum)) missing.push(key);
    }
    expect(missing).toEqual([]);
  });

  it('applies enums only once and never to unknown fields', () => {
    const schema: any = {
      definitions: { 'io.k8s.api.core.v1.ServiceSpec': { properties: { type: { type: 'string' } } } }
    };
    expect(applyKnownEnums(schema)).toEqual(['io.k8s.api.core.v1.ServiceSpec.type']);
    expect(schema.definitions['io.k8s.api.core.v1.ServiceSpec'].properties.type.enum).toContain('NodePort');
    expect(applyKnownEnums(schema)).toEqual([]);
  });

  it('marks suggestion-only lists as open', async () => {
    const schema = await loadSchema({ autoDownload: false });
    expect(schema.definitions['io.k8s.api.core.v1.Secret'].properties.type[OPEN_ENUM]).toBe(true);
    expect(validator.validateText('apiVersion: v1\nkind: Secret\nmetadata: {name: s}\ntype: example.com/custom\n')).toEqual([]);
  });

  const deployment = (spec: string) => `apiVersion: apps/v1
kind: Deployment
metadata: {name: web}
spec:
  selector: {matchLabels: {app: web}}
  template:
    metadata: {labels: {app: web}}
    spec:
${spec}`;
  const container = '      containers: [{name: web, image: nginx}]';

  it('accepts a valid manifest', () => {
    expect(validator.validateText(deployment(container))).toEqual([]);
  });

  it.each([
    ['unknown field', deployment(container + '\n      imagePort: 80'), 'spec.template.spec.imagePort', 'unknown field'],
    ['missing required field', deployment('      containers: [{image: nginx}]'), 'spec.template.spec.containers[0].name', 'missing required'],
    ['wrong type', deployment(container).replace('spec:\n  selector', 'spec:\n  replicas: "3"\n  selector'), 'spec.replicas', 'expected an integer'],
    ['bad enum', deployment(container + '\n      restartPolicy: Sometimes'), 'spec.template.spec.restartPolicy', 'invalid value'],
    ['bad quantity', deployment('      containers: [{name: web, image: nginx, resources: {limits: {memory: 128MB}}}]'), 'resources.limits.memory', 'invalid quantity'],
    ['number where string expected', 'apiVersion: v1\nkind: ConfigMap\nmetadata: {name: c}\ndata: {port: 8080}\n', 'data.port', 'quote it'],
    ['missing metadata.name', 'apiVersion: v1\nkind: ConfigMap\nmetadata: {}\n', 'metadata.name', 'missing required'],
    ['unknown kind', 'apiVersion: example.com/v1\nkind: Widget\nmetadata: {name: w}\n', '', 'Unknown resource'],
    ['broken YAML', 'kind: [', '', 'Invalid YAML']
  ])('reports %s', (_label, text, path, message) => {
    const issues = validator.validateText(text);
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.some((i) => i.path.includes(path) && i.message.includes(message)), JSON.stringify(issues)).toBe(true);
  });

  it('reports the document number in multi-document files', () => {
    const issues = validator.validateText(`apiVersion: v1\nkind: ConfigMap\nmetadata: {name: a}\n---\napiVersion: v1\nkind: ConfigMap\nmetadata: {name: b}\nbogus: 1\n`);
    expect(issues).toEqual([{ doc: 1, path: 'bogus', message: 'unknown field' }]);
  });

  it('accepts int-or-string and named ports', () => {
    const svc = (tp: string) => `apiVersion: v1\nkind: Service\nmetadata: {name: s}\nspec:\n  type: NodePort\n  ports: [{port: 80, targetPort: ${tp}}]\n`;
    expect(validator.validateText(svc('8080'))).toEqual([]);
    expect(validator.validateText(svc('http'))).toEqual([]);
    expect(validator.validateText(svc('8080').replace('NodePort', 'Nodeport'))[0]?.message).toContain('invalid value');
  });
});

import { semanticChecks } from '../../src/schema/validator.js';
import { Validators } from '../../src/utils/validators.js';

describe('Server-side rules (semantic checks)', () => {
  const paths = (doc: any) => semanticChecks(doc).map(([p]) => p);

  it('flags a selector that does not match the pod template', () => {
    const dep = { kind: 'Deployment', spec: { selector: { matchLabels: { app: 'a' } }, template: { metadata: { labels: { app: 'b' } } } } };
    expect(paths(dep)).toEqual(['spec.selector.matchLabels']);
    dep.spec.template.metadata.labels.app = 'a';
    expect(paths(dep)).toEqual([]);
  });
  it('requires Never/OnFailure for Jobs and CronJobs, and a valid schedule', () => {
    expect(paths({ kind: 'Job', spec: { template: { spec: { containers: [] } } } })).toEqual(['spec.template.spec.restartPolicy']);
    expect(paths({ kind: 'Job', spec: { template: { spec: { restartPolicy: 'Never' } } } })).toEqual([]);
    const cj = { kind: 'CronJob', spec: { schedule: 'daily', jobTemplate: { spec: { template: { spec: { restartPolicy: 'OnFailure' } } } } } };
    expect(paths(cj)).toEqual(['spec.schedule']);
  });
  it('requires Service ports unless ExternalName', () => {
    expect(paths({ kind: 'Service', spec: {} })).toEqual(['spec.ports']);
    expect(paths({ kind: 'Service', spec: { type: 'ExternalName' } })).toEqual(['spec.externalName']);
    expect(paths({ kind: 'Service', spec: { type: 'ExternalName', externalName: 'db.example.com' } })).toEqual([]);
  });
  it('requires PVC access modes and size, also in StatefulSet templates', () => {
    expect(paths({ kind: 'PersistentVolumeClaim', spec: {} })).toEqual(['spec.accessModes', 'spec.resources.requests.storage']);
    expect(paths({ kind: 'StatefulSet', spec: { selector: { matchLabels: {} }, volumeClaimTemplates: [{ spec: { accessModes: ['ReadWriteOnce'] } }] } }))
      .toEqual(['spec.volumeClaimTemplates[0].spec.resources.requests.storage']);
  });
  it('requires Ingress rules or a default backend, and absolute paths', () => {
    expect(paths({ kind: 'Ingress', spec: {} })).toEqual(['spec.rules']);
    expect(paths({ kind: 'Ingress', spec: { rules: [{ http: { paths: [{ path: 'api', pathType: 'Prefix' }] } }] } }))
      .toEqual(['spec.rules[0].http.paths[0].path']);
  });
  it('validates cron schedules', () => {
    for (const ok of ['0 3 * * *', '*/5 * * * *', '0 0 1,15 * MON-FRI', '@hourly', 'TZ=Europe/Berlin 0 9 * * *']) expect(Validators.cron(ok), ok).toBe(true);
    for (const bad of ['daily', '* * * *', '0 3 * * * *']) expect(Validators.cron(bad), bad).not.toBe(true);
  });
});

describe('Server rules found by the real-cluster check', () => {
  const paths = (doc: any) => semanticChecks(doc).map(([p]) => p);
  it('requires an image for every container', () => {
    expect(paths({ kind: 'Pod', spec: { containers: [{ name: 'a' }] } })).toEqual(['spec.containers[0].image']);
    expect(paths({ kind: 'CronJob', spec: { schedule: '@daily', jobTemplate: { spec: { template: { spec: { restartPolicy: 'Never', containers: [{ name: 'a' }] } } } } } }))
      .toEqual(['spec.jobTemplate.spec.template.spec.containers[0].image']);
  });
  it('rejects hand-written Job selectors', () => {
    expect(paths({ kind: 'Job', spec: { selector: { matchLabels: { a: 'b' } }, template: { spec: { restartPolicy: 'Never' } } } })).toEqual(['spec.selector']);
  });
  it('requires a group/version for HPA targets', () => {
    expect(paths({ kind: 'HorizontalPodAutoscaler', spec: { scaleTargetRef: { kind: 'Deployment', name: 'web' } } })).toEqual(['spec.scaleTargetRef.apiVersion']);
  });
  it('requires a port on Ingress Service backends', () => {
    const ing = { kind: 'Ingress', spec: { rules: [{ http: { paths: [{ path: '/', pathType: 'Prefix', backend: { service: { name: 's' } } }] } }] } };
    expect(paths(ing)).toEqual(['spec.rules[0].http.paths[0].backend.service.port']);
  });
});
