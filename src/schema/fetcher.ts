import fs from 'fs/promises';
import path from 'path';

const RAW_BASE = 'https://raw.githubusercontent.com/kubernetes/kubernetes';

const STABLE_URL = 'https://dl.k8s.io/release/stable.txt';

/**
 * Builds the download URL for a Kubernetes OpenAPI (swagger v2) spec.
 * `version` may be "master" (unreleased development branch) or a minor release such as "1.31" / "v1.31".
 * Use resolveVersion() first to turn "latest" into the current stable release.
 */
export function schemaUrlFor(version: string): string {
  const v = version.trim().replace(/^v/, '');
  let ref = 'master';
  if (v && v !== 'master') {
    if (!/^\d+\.\d+$/.test(v)) {
      throw new Error(`Invalid Kubernetes version "${version}". Use a minor version such as 1.31, or "latest".`);
    }
    ref = `release-${v}`;
  }
  return `${RAW_BASE}/${ref}/api/openapi-spec/swagger.json`;
}

/**
 * Resolves "latest" to the newest released minor version (e.g. "1.37") using the official
 * stable.txt. Released clusters reject fields that only exist on the development branch, so
 * "latest" must never mean master. Other values are returned unchanged.
 */
export async function resolveVersion(version: string = 'latest'): Promise<string> {
  if (version.trim() !== 'latest') return version;
  const res = await fetch(STABLE_URL, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Could not look up the latest Kubernetes release (${STABLE_URL}: HTTP ${res.status})`);
  const m = /^v?(\d+\.\d+)\./.exec((await res.text()).trim());
  if (!m) throw new Error(`Unexpected content in ${STABLE_URL}`);
  return m[1]!;
}

/**
 * Downloads the Kubernetes OpenAPI spec and writes it atomically to `outputPath`
 * (the parent directory is created if needed). The payload is validated before
 * it replaces any existing file, so a failed download never leaves a broken schema.
 */
export async function downloadSchema(outputPath: string, version: string = 'latest'): Promise<string> {
  const url = schemaUrlFor(await resolveVersion(version));
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) {
    const hint = res.status === 404 ? ' (does that Kubernetes version exist?)' : '';
    throw new Error(`Failed to download schema from ${url}: HTTP ${res.status}${hint}`);
  }
  const text = await res.text();

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Downloaded schema from ${url} is not valid JSON`);
  }
  if (!parsed || typeof parsed.definitions !== 'object') {
    throw new Error(`Downloaded file from ${url} does not look like a Kubernetes OpenAPI spec`);
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  const tmp = `${outputPath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, text, 'utf-8');
  await fs.rename(tmp, outputPath);
  return url;
}
