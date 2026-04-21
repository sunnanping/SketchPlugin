export * from './types';
export * from './registry';
export * from './stableDiffusionAdapter';
export * from './diffusersAdapter';
export * from './sketchRnnAdapter';

import { modelRegistry } from './registry';
import { StableDiffusionWebUIAdapter } from './stableDiffusionAdapter';
import { DiffusersAdapter } from './diffusersAdapter';
import { SketchRNNAdapter } from './sketchRnnAdapter';

export function initializeAdapters(): void {
  modelRegistry.registerAdapter(new StableDiffusionWebUIAdapter());
  modelRegistry.registerAdapter(new DiffusersAdapter());
  modelRegistry.registerAdapter(new SketchRNNAdapter());
  modelRegistry.loadConfigurations();
}
