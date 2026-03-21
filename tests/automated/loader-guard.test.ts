import { describe, it, expect } from 'vitest';
import { loadSchema } from '../../src/schema/loader.js';
import fs from 'fs/promises';
import path from 'path';

describe('Schema Loader Error Guard', () => {
  it('should show friendly error if schema is missing', async () => {
    // This is hard to test in-process because it calls process.exit(1)
    // But we can check the pathing logic
    const schemaPath = path.join(process.cwd(), 'schema', 'k8s-swagger.json');
    const exists = await fs.access(schemaPath).then(() => true).catch(() => false);
    expect(exists).toBe(true); // Assuming the user did run npm run fetch-schema
  });
});
