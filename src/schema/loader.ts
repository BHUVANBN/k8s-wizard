import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { downloadSchema } from './fetcher.js';
import { applyKnownEnums } from './enums.js';

export interface K8sSchema {
  definitions: {
    [key: string]: any;
  };
  paths?: {
    [key: string]: any;
  };
}

export const SCHEMA_FILENAME = 'k8s-swagger.json';

export class SchemaNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaNotFoundError';
  }
}

/** Root of the installed package (works from both src/ via tsx and dist/ after build). */
function packageRoot(): string {
  const here = path.dirname(fileURLToPath(import.meta.url)); // .../src/schema or .../dist/schema
  return path.resolve(here, '..', '..');
}

/** Per-user cache location, used by global installs. */
export function userCacheSchemaPath(): string {
  const base =
    process.env.XDG_CACHE_HOME ||
    (process.platform === 'win32' && process.env.LOCALAPPDATA) ||
    (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Caches') : path.join(os.homedir(), '.cache'));
  return path.join(base, 'k8s-wizard', SCHEMA_FILENAME);
}

/** Schema location inside a source checkout (populated by `npm run fetch-schema`). */
export function bundledSchemaPath(): string {
  return path.join(packageRoot(), 'schema', SCHEMA_FILENAME);
}

/** Candidate schema files, in priority order. */
export function schemaCandidates(): string[] {
  // An explicit override is exclusive: never silently fall back to another schema.
  if (process.env.K8S_WIZARD_SCHEMA) return [path.resolve(process.env.K8S_WIZARD_SCHEMA)];
  return [bundledSchemaPath(), userCacheSchemaPath()];
}

async function exists(p: string): Promise<boolean> {
  return fs.access(p).then(() => true, () => false);
}

export async function findSchemaPath(): Promise<string | undefined> {
  for (const candidate of schemaCandidates()) {
    if (await exists(candidate)) return candidate;
  }
  return undefined;
}

export interface LoadSchemaOptions {
  /** Download the schema into the user cache when none is found. Default: true. */
  autoDownload?: boolean;
  /** Called right before an automatic download starts. */
  onDownload?: (target: string) => void;
}

const cache = new Map<string, K8sSchema>();

export async function loadSchema(options: LoadSchemaOptions = {}): Promise<K8sSchema> {
  const { autoDownload = true, onDownload } = options;

  let schemaPath = await findSchemaPath();

  if (!schemaPath) {
    if (process.env.K8S_WIZARD_SCHEMA) {
      throw new SchemaNotFoundError(`K8S_WIZARD_SCHEMA points to a file that does not exist: ${process.env.K8S_WIZARD_SCHEMA}`);
    }
    if (!autoDownload) {
      throw new SchemaNotFoundError('Kubernetes schema not found. Run "k8s-wizard fetch-schema" to download it.');
    }
    const target = userCacheSchemaPath();
    onDownload?.(target);
    try {
      await downloadSchema(target);
    } catch (err: any) {
      throw new SchemaNotFoundError(
        `Kubernetes schema not found and the automatic download failed: ${err.message}\n` +
          '  Check your internet connection and run "k8s-wizard fetch-schema",\n' +
          '  or point K8S_WIZARD_SCHEMA at a local swagger.json file.'
      );
    }
    schemaPath = target;
  }

  const cached = cache.get(schemaPath);
  if (cached) return cached;

  let parsed: K8sSchema;
  try {
    parsed = JSON.parse(await fs.readFile(schemaPath, 'utf-8'));
  } catch (err: any) {
    throw new SchemaNotFoundError(
      `Could not read the Kubernetes schema at ${schemaPath}: ${err.message}\n` +
        '  Re-download it with "k8s-wizard fetch-schema".'
    );
  }
  if (!parsed || typeof parsed.definitions !== 'object') {
    throw new SchemaNotFoundError(`${schemaPath} is not a Kubernetes OpenAPI spec. Re-download it with "k8s-wizard fetch-schema".`);
  }

  applyKnownEnums(parsed);
  cache.set(schemaPath, parsed);
  return parsed;
}
