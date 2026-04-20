import axios, { AxiosError, AxiosInstance } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import {
  AIModelAdapter,
  AIModelConfig,
  GenerationParams,
  InputSource,
  SketchResult
} from './types';

export class DiffusersAdapter implements AIModelAdapter {
  readonly name = 'Diffusers';
  readonly type = 'diffusers';
  private config!: AIModelConfig;
  private client!: AxiosInstance;

  async initialize(config: AIModelConfig): Promise<void> {
    this.config = config;

    if (config.endpoint) {
      this.client = axios.create({
        baseURL: config.endpoint,
        timeout: 120000,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    } else if (config.apiKey) {
      this.client = axios.create({
        baseURL: 'https://api-inference.huggingface.co/models',
        timeout: 120000,
        headers: {
          'Authorization': `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json'
        }
      });
    } else {
      throw new Error('Either endpoint or apiKey is required for Diffusers adapter. Please configure it in settings.');
    }
  }

  validate(): boolean {
    return this.config.enabled && (!!this.config.endpoint || !!this.config.apiKey);
  }

  async checkConnection(): Promise<{ connected: boolean; message: string }> {
    try {
      if (this.config.apiKey) {
        const response = await this.client.get('/', { timeout: 5000 });
        return { connected: true, message: 'Connected to Hugging Face API' };
      }
      return { connected: true, message: 'Connected to custom Diffusers endpoint' };
    } catch (error) {
      const axiosError = error as AxiosError;
      if (axiosError.code === 'ECONNREFUSED') {
        return { connected: false, message: `Cannot connect to ${this.config.endpoint}. Please check your endpoint configuration.` };
      }
      if (axiosError.response?.status === 401) {
        return { connected: false, message: 'Invalid API key. Please check your Hugging Face API key in settings.' };
      }
      if (axiosError.response?.status === 403) {
        return { connected: false, message: 'API access forbidden. Please check your Hugging Face account permissions.' };
      }
      return { connected: false, message: `Connection failed: ${axiosError.message}` };
    }
  }

  async generate(input: InputSource, params: GenerationParams): Promise<SketchResult[]> {
    if (!this.validate()) {
      throw new Error('Diffusers adapter is not enabled or not configured. Please set API key or endpoint in settings.');
    }

    const connection = await this.checkConnection();
    if (!connection.connected) {
      throw new Error(connection.message);
    }

    try {
      const prompt = this.buildPrompt(input, params);
      const modelId = this.config.models?.[0] || 'runwayml/stable-diffusion-v1-5';

      const response = await this.client.post(
        `/${modelId}`,
        {
          inputs: prompt,
          parameters: {
            num_inference_steps: Math.round(50 * params.quality),
            guidance_scale: 7.5
          }
        },
        {
          responseType: 'arraybuffer'
        }
      );

      const base64Image = Buffer.from(response.data).toString('base64');
      return [this.createResult(base64Image, input, params)];
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.response?.status === 401) {
          throw new Error('Invalid API key. Please check your Hugging Face API key in settings.');
        }
        if (axiosError.response?.status === 403) {
          throw new Error('API access forbidden. Please check your Hugging Face account permissions.');
        }
        if (axiosError.response?.status === 503) {
          throw new Error('Model is currently loading on Hugging Face. Please try again in a few moments.');
        }
        if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
          throw new Error('Request to Hugging Face timed out. Please try again.');
        }
      }
      throw new Error(`Diffusers generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async iterate(baseSketch: SketchResult, params: GenerationParams): Promise<SketchResult[]> {
    if (!this.validate()) {
      throw new Error('Diffusers adapter is not enabled or not configured. Please set API key or endpoint in settings.');
    }

    const connection = await this.checkConnection();
    if (!connection.connected) {
      throw new Error(connection.message);
    }

    try {
      const modelId = this.config.models?.[0] || 'runwayml/stable-diffusion-v1-5';
      const response = await this.client.post(
        `/${modelId}/image-to-image`,
        {
          inputs: baseSketch.image,
          parameters: {
            prompt: baseSketch.metadata.input.content,
            num_inference_steps: Math.round(50 * params.quality),
            strength: params.speed
          }
        },
        {
          responseType: 'arraybuffer'
        }
      );

      const base64Image = Buffer.from(response.data).toString('base64');
      return [this.createResult(base64Image, baseSketch.metadata.input, params)];
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.response?.status === 401) {
          throw new Error('Invalid API key. Please check your Hugging Face API key in settings.');
        }
        if (axiosError.response?.status === 503) {
          throw new Error('Model is currently loading on Hugging Face. Please try again in a few moments.');
        }
      }
      throw new Error(`Diffusers iteration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  getAvailableModels(): string[] {
    return [
      'runwayml/stable-diffusion-v1-5',
      'stabilityai/stable-diffusion-2-1',
      'CompVis/stable-diffusion-v1-4',
      'hakurei/waifu-diffusion'
    ];
  }

  private buildPrompt(input: InputSource, params: GenerationParams): string {
    switch (input.type) {
      case 'text':
        return `${input.content}, sketch style, hand-drawn, pencil drawing, ${params.style}`;
      case 'url':
      case 'image':
      case 'upload':
        return `sketch style, hand-drawn, ${params.style}`;
      default:
        return `sketch, ${params.style}`;
    }
  }

  private createResult(imageData: string, input: InputSource, params: GenerationParams): SketchResult {
    return {
      id: uuidv4(),
      image: `data:image/png;base64,${imageData}`,
      metadata: {
        timestamp: Date.now(),
        parameters: { ...params },
        input: { ...input },
        modelUsed: this.name
      }
    };
  }
}
