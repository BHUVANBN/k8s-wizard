import { describe, it, expect } from 'vitest';
import { CURRICULUM } from '../../src/learn/curriculum.js';

describe('Curriculum Content Tests', () => {
  it('should have all topics defined and valid', () => {
    const topics = Object.values(CURRICULUM.topics);
    expect(topics.length).toBeGreaterThan(0);
    topics.forEach(topic => {
      expect(topic.title.length).toBeGreaterThan(0);
      expect(topic.body.length).toBeGreaterThan(10); // Minimum body content
    });
  });

  const mandatoryTopics = [
    'ch-arch', 'ch-pods', 'ch-workloads', 'ch-services', 
    'ch-ingress', 'ch-storage', 'ch-config', 'ch-security'
  ];

  it.each(mandatoryTopics)('should have %s topic', (id) => {
    expect(CURRICULUM.topics[id]).toBeDefined();
  });

  it('should have YAML examples for complex resources', () => {
    const deployment = CURRICULUM.topics['workload-deployment'];
    expect(deployment).toBeDefined();
    if (deployment) {
        expect(deployment.yaml).toBeDefined();
        expect(deployment.yaml).toContain('kind: Deployment');
    }
  });

  it('should have valid generateLinks for specific resources', () => {
    const pod = CURRICULUM.topics['pods-probes'];
    expect(pod).toBeDefined();
    if (pod) {
        expect(pod.generateLink).toBe('Pod');
    }
  });
});
