import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';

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
        id: 'sketch-rnn-quickdraw',
        name: 'Sketch-RNN QuickDraw',
        type: 'sketch-rnn',
        url: 'https://storage.googleapis.com/quickdraw-models/sketchrnn/models/quickdraw/airplane.gen.json',
        size: '10MB',
        description: 'Sketch-RNN model trained on QuickDraw dataset',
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

  static async downloadModel(model: ModelInfo, progressCallback: (progress: number, message: string) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      // 确保模型目录存在
      if (!fs.existsSync(ModelDownloader.MODELS_DIRECTORY)) {
        fs.mkdirSync(ModelDownloader.MODELS_DIRECTORY, { recursive: true });
      }

      const fileName = path.basename(model.url);
      const filePath = path.join(ModelDownloader.MODELS_DIRECTORY, fileName);
      const file = fs.createWriteStream(filePath);

      progressCallback(0, `开始下载 ${model.name}...`);

      https.get(model.url, (response) => {
        const totalSize = parseInt(response.headers['content-length'] || '0', 10);
        let downloadedSize = 0;

        response.pipe(file);

        response.on('data', (chunk) => {
          downloadedSize += chunk.length;
          const progress = Math.round((downloadedSize / totalSize) * 100);
          progressCallback(progress, `下载中: ${progress}%`);
        });

        file.on('finish', () => {
          file.close();
          progressCallback(100, `下载完成: ${model.name}`);
          resolve(filePath);
        });

        file.on('error', (error) => {
          fs.unlinkSync(filePath);
          reject(error);
        });

      }).on('error', (error) => {
        reject(error);
      });
    });
  }

  static async getModelPath(modelId: string): Promise<string> {
    const models = await this.getAvailableModels();
    const model = models.find(m => m.id === modelId);
    if (model) {
      const fileName = path.basename(model.url);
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
}
