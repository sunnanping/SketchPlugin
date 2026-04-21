import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';

export interface ModelInfo {
  id: string;
  name: string;
  type: string;
  url: string;
  size: string;
  description: string;
  version: string;
}

export class ModelDownloader {
  private static readonly MODELS_DIRECTORY = path.join(process.cwd(), 'models');
  
  static async getAvailableModels(): Promise<ModelInfo[]> {
    return [
      {
        id: 'stable-diffusion-v1-5',
        name: 'Stable Diffusion v1.5',
        type: 'stable-diffusion',
        url: 'https://huggingface.co/runwayml/stable-diffusion-v1-5/resolve/main/v1-5-pruned-emaonly.safetensors',
        size: '4.27GB',
        description: 'Stable Diffusion v1.5 - General purpose text-to-image model',
        version: '1.5'
      },
      {
        id: 'sketch-rnn-bird',
        name: 'Sketch-RNN Bird',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/bird.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for bird sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-cat',
        name: 'Sketch-RNN Cat',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/cat.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for cat sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-dog',
        name: 'Sketch-RNN Dog',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/dog.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for dog sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-elephant',
        name: 'Sketch-RNN Elephant',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/elephant.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for elephant sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-lion',
        name: 'Sketch-RNN Lion',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/lion.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for lion sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-rabbit',
        name: 'Sketch-RNN Rabbit',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/rabbit.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for rabbit sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-snake',
        name: 'Sketch-RNN Snake',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/snake.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for snake sketches',
        version: '1.0'
      },
      {
        id: 'sketch-rnn-turtle',
        name: 'Sketch-RNN Turtle',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/turtle.gen.json',
        size: '5MB',
        description: 'Sketch-RNN model for turtle sketches',
        version: '1.0'
      },
      {
        id: 'diffusers-tiny',
        name: 'Diffusers Tiny Model',
        type: 'diffusers',
        url: 'https://huggingface.co/google/tiny-random-diffusion/resolve/main/model.safetensors',
        size: '100MB',
        description: 'Tiny diffusion model for testing',
        version: '1.0'
      }
    ];
  }

  static getSketchRnnCategories(): string[] {
    return ['bird', 'cat', 'dog', 'elephant', 'lion', 'rabbit', 'snake', 'turtle'];
  }

  static async downloadModel(model: ModelInfo, progressCallback: (progress: number, message: string) => void): Promise<string> {
    if (!fs.existsSync(ModelDownloader.MODELS_DIRECTORY)) {
      fs.mkdirSync(ModelDownloader.MODELS_DIRECTORY, { recursive: true });
    }

    const fileName = path.basename(model.url);
    const filePath = path.join(ModelDownloader.MODELS_DIRECTORY, model.type === 'sketch-rnn' ? 'sketch-rnn' : '', fileName);

    if (model.type === 'sketch-rnn') {
      const sketchRnnDir = path.join(ModelDownloader.MODELS_DIRECTORY, 'sketch-rnn');
      if (!fs.existsSync(sketchRnnDir)) {
        fs.mkdirSync(sketchRnnDir, { recursive: true });
      }
    }

    progressCallback(0, `开始下载 ${model.name}...`);

    try {
      const response = await axios({
        method: 'get',
        url: model.url,
        responseType: 'stream',
        timeout: 300000
      });

      const contentLength = response.headers['content-length'];
      const totalSize = parseInt(String(contentLength || '0'), 10);
      let downloadedSize = 0;

      const writer = fs.createWriteStream(filePath);

      response.data.on('data', (chunk: Buffer) => {
        downloadedSize += chunk.length;
        const progress = totalSize > 0 ? Math.round((downloadedSize / totalSize) * 100) : 0;
        progressCallback(progress, `下载中: ${progress}%`);
      });

      response.data.pipe(writer);

      return new Promise((resolve, reject) => {
        writer.on('finish', () => {
          progressCallback(100, `下载完成: ${model.name}`);
          resolve(filePath);
        });
        writer.on('error', (error: Error) => {
          fs.unlinkSync(filePath);
          reject(error);
        });
      });
    } catch (error) {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      throw error;
    }
  }

  static async getModelPath(modelId: string): Promise<string> {
    const models = await this.getAvailableModels();
    const model = models.find(m => m.id === modelId);
    if (model) {
      const fileName = path.basename(model.url);
      if (model.type === 'sketch-rnn') {
        return path.join(ModelDownloader.MODELS_DIRECTORY, 'sketch-rnn', fileName);
      }
      return path.join(ModelDownloader.MODELS_DIRECTORY, fileName);
    }
    return '';
  }

  static async isModelInstalled(modelId: string): Promise<boolean> {
    const modelPath = await this.getModelPath(modelId);
    return fs.existsSync(modelPath);
  }

  static async installModel(modelId: string, progressCallback: (progress: number, message: string) => void): Promise<string> {
    const models = await this.getAvailableModels();
    const model = models.find(m => m.id === modelId);
    
    if (!model) {
      throw new Error(`Model ${modelId} not found`);
    }

    if (await this.isModelInstalled(modelId)) {
      return this.getModelPath(modelId);
    }

    return this.downloadModel(model, progressCallback);
  }

  static async downloadAllSketchRnnModels(progressCallback: (progress: number, message: string) => void): Promise<void> {
    const categories = this.getSketchRnnCategories();
    const total = categories.length;
    let completed = 0;

    for (const category of categories) {
      const modelId = `sketch-rnn-${category}`;
      try {
        await this.installModel(modelId, (p, msg) => {
          const overallProgress = Math.round(((completed * 100 + p) / total));
          progressCallback(overallProgress, `${msg} (${completed + 1}/${total})`);
        });
        completed++;
      } catch (error) {
        console.error(`Failed to download model for ${category}:`, error);
      }
    }

    progressCallback(100, `下载完成: ${completed}/${total} 个模型`);
  }
}