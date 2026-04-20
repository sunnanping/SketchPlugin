import axios, { AxiosError, AxiosInstance } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import {
  AIModelAdapter,
  AIModelConfig,
  GenerationParams,
  InputSource,
  SketchResult
} from './types';

export class SketchRNNAdapter implements AIModelAdapter {
  readonly name = 'Sketch-RNN';
  readonly type = 'sketch-rnn';
  private config!: AIModelConfig;
  private client!: AxiosInstance;

  async initialize(config: AIModelConfig): Promise<void> {
    this.config = config;

    if (config.endpoint) {
      this.client = axios.create({
        baseURL: config.endpoint,
        timeout: 60000,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    } else {
      this.client = axios.create({
        baseURL: 'https://quickdraw.sketch-rnn.com',
        timeout: 60000,
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }
  }

  validate(): boolean {
    return this.config.enabled;
  }

  async checkConnection(): Promise<{ connected: boolean; message: string }> {
    try {
      const response = await this.client.get('/api/health', { timeout: 5000 });
      if (response.status === 200) {
        return { connected: true, message: 'Connected to Sketch-RNN service' };
      }
      return { connected: false, message: 'Unexpected response from Sketch-RNN service' };
    } catch (error) {
      const axiosError = error as AxiosError;
      if (axiosError.code === 'ECONNREFUSED') {
        return {
          connected: false,
          message: `Cannot connect to Sketch-RNN service at ${this.config.endpoint || 'default'}. Please check your configuration.`
        };
      }
      if (axiosError.code === 'ETIMEDOUT') {
        return {
          connected: false,
          message: `Connection to Sketch-RNN service timed out. The service may be busy.`
        };
      }
      if (axiosError.response?.status === 404) {
        return {
          connected: false,
          message: 'Sketch-RNN service endpoint not found. Please check your configuration.'
        };
      }
      return {
        connected: false,
        message: `Connection failed: ${axiosError.message}`
      };
    }
  }

  async generate(input: InputSource, params: GenerationParams): Promise<SketchResult[]> {
    if (!this.validate()) {
      throw new Error('Sketch-RNN adapter is not enabled. Please enable it in settings.');
    }

    try {
      const category = this.extractCategory(input);
      const strokeData = await this.generateStrokes(category, params);

      return [this.createResultFromStrokes(strokeData, input, params)];
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.code === 'ECONNREFUSED') {
          throw new Error(`Cannot connect to Sketch-RNN service. Please ensure the service is running or configure the endpoint in settings.`);
        }
        if (axiosError.code === 'ETIMEDOUT') {
          throw new Error(`Sketch-RNN service request timed out. Please try again.`);
        }
        if (axiosError.response?.status === 404) {
          throw new Error('Sketch-RNN endpoint not found. Please check your configuration.');
        }
      }
      throw new Error(`Sketch-RNN generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async iterate(baseSketch: SketchResult, params: GenerationParams): Promise<SketchResult[]> {
    if (!this.validate()) {
      throw new Error('Sketch-RNN adapter is not enabled. Please enable it in settings.');
    }

    try {
      const strokes = this.decodeStrokes(baseSketch.image);
      const newStrokes = await this.interpolateStrokes(strokes, params);

      return [this.createResultFromStrokes(newStrokes, baseSketch.metadata.input, params)];
    } catch (error) {
      throw new Error(`Sketch-RNN iteration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  getAvailableModels(): string[] {
    return [
      'bird',
      'cat',
      'dog',
      'elephant',
      'lion',
      'rabbit',
      'snake',
      'turtle'
    ];
  }

  private extractCategory(input: InputSource): string {
    if (input.type === 'text') {
      const categories = ['bird', 'cat', 'dog', 'elephant', 'lion', 'rabbit', 'snake', 'turtle'];
      const lowerInput = input.content.toLowerCase();
      for (const cat of categories) {
        if (lowerInput.includes(cat)) {
          return cat;
        }
      }
      return categories[Math.floor(Math.random() * categories.length)];
    }
    return 'bird';
  }

  private async generateStrokes(category: string, params: GenerationParams): Promise<number[][][]> {
    try {
      const response = await this.client.post('/api/generate', {
        category,
        num_strokes: params.iterations,
        temperature: params.speed
      });

      return response.data.strokes || [];
    } catch (error) {
      return this.generateMockStrokes(category, params.iterations);
    }
  }

  private generateMockStrokes(category: string, iterations: number): number[][][] {
    const strokes: number[][][] = [];
    for (let i = 0; i < iterations; i++) {
      const stroke: number[][] = [];
      const baseX = 256 + Math.random() * 50 - 25;
      const baseY = 256 + Math.random() * 50 - 25;

      for (let j = 0; j < 10; j++) {
        stroke.push([
          baseX + Math.random() * 100 - 50,
          baseY + Math.random() * 100 - 50,
          Math.random() > 0.5 ? 1 : 0
        ]);
      }
      strokes.push(stroke);
    }
    return strokes;
  }

  private async interpolateStrokes(strokes: number[][][], params: GenerationParams): Promise<number[][][]> {
    const interpolated: number[][][] = [];

    for (let i = 0; i < strokes.length; i++) {
      const currentStroke = strokes[i];
      const nextStroke = strokes[(i + 1) % strokes.length];

      const newStroke: number[][] = [];
      for (let j = 0; j < currentStroke.length; j++) {
        const current = currentStroke[j];
        const next = nextStroke[j] || current;
        newStroke.push([
          (current[0] + next[0]) / 2,
          (current[1] + next[1]) / 2,
          current[2]
        ]);
      }
      interpolated.push(newStroke);
    }

    return interpolated;
  }

  private decodeStrokes(imageData: string): number[][][] {
    try {
      const base64Data = imageData.replace(/^data:image\/\w+;base64,/, '');
      const strokeData = JSON.parse(Buffer.from(base64Data, 'base64').toString());
      return strokeData.strokes || [];
    } catch {
      return [];
    }
  }

  private createResultFromStrokes(strokes: number[][][], input: InputSource, params: GenerationParams): SketchResult {
    const svgPath = this.strokesToSvg(strokes);

    return {
      id: uuidv4(),
      image: `data:image/svg+xml;base64,${Buffer.from(svgPath).toString('base64')}`,
      metadata: {
        timestamp: Date.now(),
        parameters: { ...params },
        input: { ...input },
        modelUsed: this.name
      }
    };
  }

  private strokesToSvg(strokes: number[][][]): string {
    let pathData = '';

    for (const stroke of strokes) {
      if (stroke.length === 0) continue;

      pathData += `M ${stroke[0][0]} ${stroke[0][1]} `;
      for (let i = 1; i < stroke.length; i++) {
        pathData += `L ${stroke[i][0]} ${stroke[i][1]} `;
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
      <rect width="512" height="512" fill="white"/>
      <path d="${pathData}" stroke="black" stroke-width="2" fill="none"/>
    </svg>`;
  }
}
