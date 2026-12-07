import { describe, it, expect } from 'vitest';
import { FieldClassifier, FieldTier } from '../../src/schema/classifier.js';
import { Validators } from '../../src/utils/validators.js';
import { parseKeyValues, toIntOrString, shortDescription } from '../../src/prompts/engine.js';
import { fitToWidth, visibleWidth, wrapText, stripAnsi } from '../../src/utils/tui-layout.js';
import { flattenRows, parseEditedValue } from '../../src/builder/visual-engine.js';
import { findTopic, renderDocLines } from '../../src/learn/engine.js';
import { safeFileStem } from '../../src/output/writer.js';
import { filterResources } from '../../src/prompts/resource-select.js';
import type { ResourceType } from '../../src/schema/resolver.js';
import { versionRank } from '../../src/schema/resolver.js';
import { CURRICULUM } from '../../src/learn/curriculum.js';
import chalk from 'chalk';

describe('FieldClassifier', () => {
  it('always asks required fields and never asks read-only ones', () => {
    expect(FieldClassifier.classify('containers', ['spec'], { required: true })).toBe(FieldTier.Basic);
    expect(FieldClassifier.classify('status', [])).toBe(FieldTier.Hidden);
    expect(FieldClassifier.classify('uid', ['metadata'])).toBe(FieldTier.Hidden);
    expect(FieldClassifier.classify('managedFields', ['spec', 'template', 'metadata'])).toBe(FieldTier.Hidden);
  });
  it('asks name/namespace/labels on the root metadata but only labels on nested metadata', () => {
    expect(FieldClassifier.classify('namespace', ['metadata'])).toBe(FieldTier.Basic);
    expect(FieldClassifier.classify('annotations', ['metadata'])).toBe(FieldTier.Advanced);
    expect(FieldClassifier.classify('name', ['spec', 'template', 'metadata'])).toBe(FieldTier.Advanced);
    expect(FieldClassifier.classify('labels', ['spec', 'template', 'metadata'])).toBe(FieldTier.Basic);
  });
  it('asks root content of spec-less resources', () => {
    expect(FieldClassifier.classify('data', [])).toBe(FieldTier.Basic);
    expect(FieldClassifier.classify('rules', [])).toBe(FieldTier.Basic);
  });
});

describe('Validators', () => {
  it('validates names', () => {
    expect(Validators.dnsName('my-app.v1')).toBe(true);
    expect(Validators.dnsName('My_App')).not.toBe(true);
    expect(Validators.dnsLabel('a.b')).not.toBe(true);
  });
  it('lets optional numbers be skipped', () => {
    expect(Validators.integer(undefined)).toBe(true);
    expect(Validators.port(undefined)).toBe(true);
    expect(Validators.port(70000)).not.toBe(true);
  });
  it('validates labels and quantities', () => {
    expect(Validators.labelKey('app.kubernetes.io/name')).toBe(true);
    expect(Validators.labelKey('-bad')).not.toBe(true);
    expect(Validators.labelValue('')).toBe(true);
    expect(Validators.labelValue('has space')).not.toBe(true);
    for (const q of ['500m', '1', '0.5', '128Mi', '10Gi', '1e3']) expect(Validators.quantity(q)).toBe(true);
    expect(Validators.quantity('128MB')).not.toBe(true);
  });
});

describe('Prompt helpers', () => {
  it('parses key=value lists', () => {
    expect(parseKeyValues('a=1, b = two ,c=')).toEqual({ a: '1', b: 'two', c: '' });
    expect(parseKeyValues('')).toEqual({});
    expect(typeof parseKeyValues('novalue')).toBe('string');
  });
  it('handles IntOrString', () => {
    expect(toIntOrString('8080')).toBe(8080);
    expect(toIntOrString('http')).toBe('http');
    expect(toIntOrString('25%')).toBe('25%');
  });
  it('shortens descriptions', () => {
    expect(shortDescription('First sentence. Second sentence.')).toBe('First sentence.');
    expect(shortDescription('x'.repeat(200), 20)).toHaveLength(20);
  });
});

describe('TUI layout helpers', () => {
  it('measures and fits colored text by visible width', () => {
    const colored = chalk.red('hello') + ' ' + chalk.blue('world');
    expect(visibleWidth(colored)).toBe(11);
    expect(visibleWidth(fitToWidth(colored, 20))).toBe(20);
    expect(visibleWidth(fitToWidth(colored, 6))).toBe(6);
    expect(stripAnsi(fitToWidth('abcdef', 4))).toBe('abc…');
    expect(visibleWidth('🚀 go')).toBe(5);
  });
  it('wraps text while keeping line breaks', () => {
    const lines = wrapText('- one two three four\n- five', 10);
    expect(lines[0]).toBe('- one two');
    expect(lines).toContain('- five');
    for (const l of lines) expect(visibleWidth(l)).toBeLessThanOrEqual(10);
  });
});

describe('Visual builder helpers', () => {
  it('flattens objects and arrays into rows', () => {
    const rows = flattenRows({ a: 1, b: { c: [1, { d: 'x' }] } });
    expect(rows.map((r) => r.path.join('.'))).toEqual(['a', 'b', 'b.c', 'b.c.0', 'b.c.1', 'b.c.1.d']);
  });
  it('keeps the original type when editing', () => {
    expect(parseEditedValue('123', 'old')).toBe('123'); // label values stay strings
    expect(parseEditedValue('5', 3)).toBe(5);
    expect(parseEditedValue('true', false)).toBe(true);
    expect(parseEditedValue('[a, b]', undefined)).toEqual(['a', 'b']);
    expect(parseEditedValue('"8080"', undefined)).toBe('8080');
  });
});

describe('Learn helpers', () => {
  it('finds topics by id or title fragment', () => {
    expect(findTopic('pods-probes')?.id).toBe('pods-probes');
    expect(findTopic('PROBES')?.id).toBe('pods-probes');
    expect(findTopic('nope-nope')).toBeUndefined();
  });
  it('renders every topic within the pane width', () => {
    for (const topic of Object.values(CURRICULUM.topics)) {
      const lines = renderDocLines(topic, 60).filter((l) => !l.startsWith('  ')); // YAML may be wider; it is clipped
      for (const l of lines) expect(visibleWidth(l)).toBeLessThanOrEqual(61);
    }
  });
  it('every topic referenced in the tree exists', () => {
    const ids = [...CURRICULUM.root, ...Object.values(CURRICULUM.topics).flatMap((t) => t.children ?? [])];
    for (const id of ids) expect(CURRICULUM.topics[id], id).toBeDefined();
  });
});

describe('Misc', () => {
  it('makes safe file names', () => {
    expect(safeFileStem('My App!')).toBe('my-app');
    expect(safeFileStem('')).toBe('resource');
  });
  it('ranks API versions', () => {
    expect(versionRank('v2')).toBeGreaterThan(versionRank('v1'));
    expect(versionRank('v1')).toBeGreaterThan(versionRank('v2beta2'));
    expect(versionRank('v1beta2')).toBeGreaterThan(versionRank('v1beta1'));
    expect(versionRank('v1beta1')).toBeGreaterThan(versionRank('v1alpha3'));
  });
  it('filters resources by search term, hiding old versions unless asked', () => {
    const mk = (kind: string, apiVersion: string, preferred: boolean): ResourceType => ({
      kind, apiVersion, preferred, group: '', version: apiVersion, defName: `${kind}.${apiVersion}`, stability: 'stable'
    });
    const all = [mk('HorizontalPodAutoscaler', 'autoscaling/v2', true), mk('HorizontalPodAutoscaler', 'autoscaling/v1', false), mk('Pod', 'v1', true)];
    expect(filterResources(all, 'hpa').length).toBe(0);
    expect(filterResources(all, 'horizontal').map((r) => r.apiVersion)).toEqual(['autoscaling/v2']);
    expect(filterResources(all, 'horizontal v1').map((r) => r.apiVersion)).toEqual(['autoscaling/v1']);
  });
});

describe('FieldClassifier: resources', () => {
  it('asks container resources but not pod-level resources by default', () => {
    expect(FieldClassifier.classify('resources', ['spec', 'containers[0]'], { siblings: ['name', 'image', 'resources'] })).toBe(FieldTier.Basic);
    expect(FieldClassifier.classify('resources', ['spec'], { siblings: ['containers', 'resources'] })).toBe(FieldTier.Advanced);
  });
});

import { editDistance } from '../../src/commands/generate.js';
describe('Typo suggestions', () => {
  it('computes edit distance', () => {
    expect(editDistance('deploymnt', 'deployment')).toBe(1);
    expect(editDistance('svc', 'service')).toBeGreaterThan(2);
  });
});

import { applyImpliedDefaults } from '../../src/prompts/engine.js';
describe('Implied defaults', () => {
  it('fills RBAC apiGroups that have only one valid value', () => {
    const rb = applyImpliedDefaults({
      apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'RoleBinding',
      roleRef: { kind: 'Role', name: 'r' },
      subjects: [{ kind: 'User', name: 'u' }, { kind: 'ServiceAccount', name: 'sa' }]
    });
    expect(rb.roleRef.apiGroup).toBe('rbac.authorization.k8s.io');
    expect(rb.subjects[0].apiGroup).toBe('rbac.authorization.k8s.io');
    expect(rb.subjects[1].apiGroup).toBeUndefined();
  });
  it('leaves other resources alone', () => {
    expect(applyImpliedDefaults({ apiVersion: 'v1', kind: 'Pod', roleRef: {} })).toEqual({ apiVersion: 'v1', kind: 'Pod', roleRef: {} });
  });
});

describe('Derived names', () => {
  it('names APIServices and CRDs as Kubernetes requires', () => {
    expect(applyImpliedDefaults({ kind: 'APIService', metadata: {}, spec: { group: 'metrics.example.com', version: 'v1' } }).metadata.name)
      .toBe('v1.metrics.example.com');
    expect(applyImpliedDefaults({ kind: 'CustomResourceDefinition', metadata: {}, spec: { group: 'example.com', names: { plural: 'widgets' } } }).metadata.name)
      .toBe('widgets.example.com');
  });
});
