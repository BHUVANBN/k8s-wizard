// Dev helper: downloads the Kubernetes OpenAPI spec into ./schema of this checkout.
// Usage: npm run fetch-schema [-- <version>]   e.g. npm run fetch-schema -- 1.31
import { downloadSchema } from '../src/schema/fetcher.js';
import { bundledSchemaPath } from '../src/schema/loader.js';

const version = process.argv[2] ?? 'latest';
const target = bundledSchemaPath();

console.log(`Downloading Kubernetes schema (${version})...`);
downloadSchema(target, version)
  .then((url) => console.log(`Schema downloaded from ${url}\nSaved to ${target}`))
  .catch((err) => {
    console.error('Error downloading schema:', err.message);
    process.exit(1);
  });
