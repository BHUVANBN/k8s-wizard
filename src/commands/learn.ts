import { LearnEngine } from '../learn/engine.js';
import { generateAction } from './generate.js';

export async function learnAction(topicId?: string) {
  const engine = new LearnEngine();
  const resourceToGenerate = await engine.start(topicId);
  
  if (resourceToGenerate !== undefined) {
    console.log(`\nLaunching generator for: ${resourceToGenerate}`);
    await generateAction(resourceToGenerate);
  }
}
