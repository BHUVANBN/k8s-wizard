import fs from 'fs';
import { bundledSchemaPath, userCacheSchemaPath } from '../src/schema/loader.js';

/** True when a real schema is available locally (tests that need it are skipped otherwise). */
export const hasSchema =
  fs.existsSync(process.env.K8S_WIZARD_SCHEMA ?? '') || fs.existsSync(bundledSchemaPath()) || fs.existsSync(userCacheSchemaPath());

export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
