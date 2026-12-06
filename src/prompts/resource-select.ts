import { search, Separator } from '@inquirer/prompts';
import chalk from 'chalk';
import { SchemaResolver } from '../schema/resolver.js';
import type { ResourceType } from '../schema/resolver.js';

/** Shown first when nothing has been typed yet. */
export const COMMON_KINDS = [
  'Deployment',
  'Service',
  'Pod',
  'ConfigMap',
  'Secret',
  'Ingress',
  'PersistentVolumeClaim',
  'StatefulSet',
  'DaemonSet',
  'Job',
  'CronJob',
  'Namespace',
  'ServiceAccount',
  'Role',
  'RoleBinding',
  'HorizontalPodAutoscaler',
  'NetworkPolicy'
];

function label(r: ResourceType): string {
  const tag = r.stability === 'stable' ? '' : chalk.yellow(` [${r.stability}]`);
  return `${r.kind} ${chalk.gray(`(${r.apiVersion})`)}${tag}`;
}

/** Filters resources for a search term. Matches kind, group or apiVersion; non-preferred versions only when searched for. */
export function filterResources(resources: ResourceType[], term: string | undefined): ResourceType[] {
  const t = (term ?? '').trim().toLowerCase();
  if (!t) return [];
  const matches = resources.filter((r) => {
    const hay = `${r.kind} ${r.apiVersion}`.toLowerCase();
    return t.split(/\s+/).every((w) => hay.includes(w));
  });
  // Show older/alpha versions only if the user is clearly looking for a version.
  const wantsVersions = /\bv\d|alpha|beta|\//.test(t);
  const visible = wantsVersions ? matches : matches.filter((r) => r.preferred);
  return visible.sort((a, b) => {
    const aStarts = a.kind.toLowerCase().startsWith(t) ? 0 : 1;
    const bStarts = b.kind.toLowerCase().startsWith(t) ? 0 : 1;
    return aStarts - bStarts || a.kind.localeCompare(b.kind);
  });
}

export async function promptResourceSelect(resolver: SchemaResolver): Promise<string> {
  const resources = resolver.getAllResourceTypes();
  const preferred = resources.filter((r) => r.preferred);
  const common = COMMON_KINDS.map((k) => preferred.find((r) => r.kind === k)).filter((r): r is ResourceType => !!r);
  const others = preferred.filter((r) => !COMMON_KINDS.includes(r.kind));

  return await search<string>({
    message: 'What resource type do you want to generate?' + chalk.gray(' (type to search)'),
    pageSize: 15,
    source: (term) => {
      if (!term || !term.trim()) {
        return [
          new Separator(chalk.gray('── Common ──')),
          ...common.map((r) => ({ name: label(r), value: r.defName })),
          new Separator(chalk.gray('── All resources ──')),
          ...others.map((r) => ({ name: label(r), value: r.defName }))
        ];
      }
      return filterResources(resources, term).map((r) => ({ name: label(r), value: r.defName }));
    }
  });
}
