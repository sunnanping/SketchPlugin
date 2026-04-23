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
    // 按照优先级排序：Sketch-RNN > Diffusers > Stable Diffusion WebUI
    const priorityOrder = ['sketch-rnn', 'diffusers', 'stable-diffusion'];
    
    return Array.from(this.configs.values()).sort((a, b) => {
      const priorityA = priorityOrder.indexOf(a.type);
      const priorityB = priorityOrder.indexOf(b.type);
      
      // 优先级高的排在前面
      if (priorityA !== priorityB) {
        return priorityA - priorityB;
      }
      
      // 同优先级下，启用的排在前面
      if (a.enabled !== b.enabled) {
        return a.enabled ? -1 : 1;
      }
      
      return 0;
    });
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
      console.error('Error loading AI models config while loading Configurations of Sketch Registry:', error);
    }

    if (!this.configs.has('sketch-rnn')) {
      this.configs.set('sketch-rnn', {
        id: 'sketch-rnn',
        name: 'Sketch-RNN',
        type: 'sketch-rnn',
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

    if (!this.configs.has('stable-diffusion-webui')) {
      this.configs.set('stable-diffusion-webui', {
        id: 'stable-diffusion-webui',
        name: 'Stable Diffusion WebUI',
        type: 'stable-diffusion',
        endpoint: 'http://127.0.0.1:7860',
        enabled: false
      });
    }

    // 不在这里初始化适配器，避免异步操作影响插件激活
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
