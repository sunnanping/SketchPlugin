import * as vscode from 'vscode';
import { AIModelAdapter, AIModelConfig, ModelRegistry } from './types';

export class ModelRegistryImpl implements ModelRegistry {
  private adapters: Map<string, AIModelAdapter> = new Map();
  private configs: Map<string, AIModelConfig> = new Map();
  private context?: vscode.ExtensionContext;

  setContext(context: vscode.ExtensionContext) {
    this.context = context;
    this.loadConfigurations();
  }

  registerAdapter(adapter: AIModelAdapter): void {
    this.adapters.set(adapter.type, adapter);
  }

  getAdapter(type: string): AIModelAdapter | null {
    return this.adapters.get(type) || null;
  }

  getAllAdapters(): AIModelAdapter[] {
    return Array.from(this.adapters.values());
  }

  listAvailableModels(): AIModelConfig[] {
    return Array.from(this.configs.values());
  }

  loadConfigurations(): void {
    const config = vscode.workspace.getConfiguration('sketchPlugin');

    try {
      const modelsConfig = config.get('aiModels', {} as Record<string, AIModelConfig>);

      for (const [id, modelConfig] of Object.entries(modelsConfig)) {
        this.configs.set(id, {
          ...modelConfig,
          id: id
        });
      }
    } catch (error) {
      console.error('Error loading AI models config:', error);
    }

    if (!this.configs.has('stable-diffusion-webui')) {
      this.configs.set('stable-diffusion-webui', {
        id: 'stable-diffusion-webui',
        name: 'Stable Diffusion WebUI',
        type: 'stable-diffusion',
        endpoint: 'http://127.0.0.1:7860',
        enabled: true
      });
    }

    if (!this.configs.has('diffusers-local')) {
      this.configs.set('diffusers-local', {
        id: 'diffusers-local',
        name: 'Diffusers (Local)',
        type: 'diffusers',
        enabled: false
      });
    }

    if (!this.configs.has('sketch-rnn')) {
      this.configs.set('sketch-rnn', {
        id: 'sketch-rnn',
        name: 'Sketch-RNN',
        type: 'sketch-rnn',
        enabled: false
      });
    }

    this.initializeAdapters().catch(err => {
      console.error('Failed to initialize adapters:', err);
    });
  }

  private async initializeAdapters(): Promise<void> {
    for (const [id, config] of this.configs.entries()) {
      if (config.enabled) {
        const adapter = this.adapters.get(config.type);
        if (adapter) {
          try {
            await adapter.initialize(config);
          } catch (error) {
            console.error(`Failed to initialize ${config.name}:`, error);
          }
        }
      }
    }
  }
}

export const modelRegistry = new ModelRegistryImpl();
