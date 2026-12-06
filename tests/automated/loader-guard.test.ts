import { describe, it, expect, afterEach } from 'vitest';
import path from 'path';
import { loadSchema, SchemaNotFoundError, schemaCandidates, userCacheSchemaPath } from '../../src/schema/loader.js';
import { schemaUrlFor } from '../../src/schema/fetcher.js';

describe('Schema loader', () => {
  const saved = process.env.K8S_WIZARD_SCHEMA;
  afterEach(() => {
    if (saved === undefined) delete process.env.K8S_WIZARD_SCHEMA;
    else process.env.K8S_WIZARD_SCHEMA = saved;
  });

  it('throws a friendly SchemaNotFoundError (instead of exiting) when the configured file is missing', async () => {
    process.env.K8S_WIZARD_SCHEMA = path.join('/nonexistent', 'swagger.json');
    await expect(loadSchema({ autoDownload: false })).rejects.toBeInstanceOf(SchemaNotFoundError);
  });

  it('does not depend on the current working directory', () => {
    delete process.env.K8S_WIZARD_SCHEMA;
    const candidates = schemaCandidates();
    expect(candidates).toContain(userCacheSchemaPath());
    for (const c of candidates) expect(path.isAbsolute(c)).toBe(true);
  });

  it('builds download URLs for latest and pinned versions', () => {
    expect(schemaUrlFor('latest')).toContain('/master/');
    expect(schemaUrlFor('1.31')).toContain('/release-1.31/');
    expect(schemaUrlFor('v1.30')).toContain('/release-1.30/');
    expect(() => schemaUrlFor('banana')).toThrow(/Invalid Kubernetes version/);
  });
});
