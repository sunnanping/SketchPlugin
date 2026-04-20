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
    const modelsConfig = config.get<Record<string, any>>('aiModels', {});

    for (const [id, modelConfig] of Object.entries(modelsConfig)) {
      this.configs.set(id, {
        ...modelConfig,
        id
      } as AIModelConfig);
    }

    this._addDefaultModelIfNotExists('stable-diffusion-webui', {
      id: 'stable-diffusion-webui',
      name: 'Stable Diffusion WebUI',
      type: 'stable-diffusion',
      endpoint: 'http://127.0.0.1:7860',
      enabled: true
    });

    this._addDefaultModelIfNotExists('diffusers-local', {
      id: 'diffusers-local',
      name: 'Diffusers (Local)',
      type: 'diffusers',
      enabled: false
    });

    this._addDefaultModelIfNotExists('sketch-rnn', {
      id: 'sketch-rnn',
      name: 'Sketch-RNN',
      type: 'sketch-rnn',
      enabled: false
    });

    this.initializeAdapters().catch(err => {
      console.error('Failed to initialize adapters:', err);
    });
  }

  private _addDefaultModelIfNotExists(id: string, config: AIModelConfig) {
    if (!this.configs.has(id)) {
      this.configs.set(id, config);
    }
  }

  async saveConfiguration(config: AIModelConfig): Promise<void> {
    const vscodeConfig = vscode.workspace.getConfiguration('sketchPlugin');
    const modelsConfig = vscodeConfig.get<Record<string, any>>('aiModels', {});
    
    modelsConfig[config.id] = config;
    this.configs.set(config.id, config);
    
    await vscodeConfig.update('aiModels', modelsConfig, vscode.ConfigurationTarget.Global);
    
    if (config.enabled) {
      const adapter = this.adapters.get(config.type);
      if (adapter) {
        try {
          await adapter.initialize(config);
        } catch (err) {
          console.error('Adapter init failed:', err);
        }
      }
    }
  }

public async initializeAdapters(): Promise<void> {
    for (const [id, config] of this.configs.entries()) {
      if (config.enabled) {
        const adapter = this.adapters.get(config.type);
        if (adapter) {
          try {
            await adapter.initialize(config);
            console.log(`Initialized adapter: ${config.name}`);
          } catch (error) {
            console.warn(`Failed to initialize ${config.name}:`, error);
          }
        }
      }
    }
  }

  getEnabledAdapter(): AIModelAdapter | null {
    for (const [id, config] of this.configs.entries()) {
      if (config.enabled) {
        const adapter = this.adapters.get(config.type);
        if (adapter) {
          return adapter;
        }
      }
    }
    return null;
  }
}

export const modelRegistry = new ModelRegistryImpl();
