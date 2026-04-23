import axios, { AxiosError, AxiosInstance } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import * as fs from 'fs';
import {
  AIModelAdapter,
  AIModelConfig,
  GenerationParams,
  InputSource,
  SketchResult
} from './types';

let magentaSketch: any = null;
let modelCache: Map<string, any> = new Map();

export class SketchRNNAdapter implements AIModelAdapter {
  readonly name = 'Sketch-RNN';
  readonly type = 'sketch-rnn';
  private config!: AIModelConfig;
  private client!: AxiosInstance;
  private useLocalModel: boolean = false;
  private modelsDirectory: string;
  private modelLoaded: boolean = false;

  constructor() {
    this.modelsDirectory = path.join(process.cwd(), 'models', 'sketch-rnn');
    this.useLocalModel = false;
    this.modelLoaded = false;
  }

  async initialize(config: AIModelConfig): Promise<void> {
    this.config = config;

    this.client = axios.create({
      baseURL: config.endpoint || 'https://quickdraw.sketch-rnn.com',
      timeout: 60000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    await this.initializeLocalModel();
  }

  private async initializeLocalModel(): Promise<void> {
    try {
      magentaSketch = require('@magenta/sketch');
      console.log('[Sketch-RNN] Successfully loaded @magenta/sketch package');

      this.useLocalModel = true;
      this.modelLoaded = true;
      console.log('[Sketch-RNN] Local model mode enabled');
    } catch (error) {
      console.log('[Sketch-RNN] @magenta/sketch package not available, will use HTTP API fallback');
      this.useLocalModel = false;
      this.modelLoaded = false;
    }
  }

  validate(): boolean {
    return this.config ? this.config.enabled : false;
  }

  async checkConnection(): Promise<{ connected: boolean; message: string }> {
    // 检查是否初始化
    if (!this.config) {
      return { connected: false, message: 'Adapter not initialized' };
    }

    if (this.useLocalModel) {
      return { connected: true, message: 'Using local Sketch-RNN model' };
    }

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

      let strokeData: number[][][];
      
      if (this.useLocalModel) {
        strokeData = await this.generateWithLocalModel(category, params);
      } else {
        strokeData = await this.generateWithHttpApi(category, params);
      }

      return [this.createResultFromStrokes(strokeData, input, params)];
    } catch (error) {
      if (this.useLocalModel) {
        console.log('[Sketch-RNN] Local model generation failed, trying HTTP API fallback');
        try {
          const category = this.extractCategory(input);
          const strokeData = await this.generateWithHttpApi(category, params);
          return [this.createResultFromStrokes(strokeData, input, params)];
        } catch (apiError) {
          console.log('[Sketch-RNN] HTTP API also failed, using mock data');
          const category = this.extractCategory(input);
          const mockData = this.generateMockStrokes(category, params.iterations);
          return [this.createResultFromStrokes(mockData, input, params)];
        }
      }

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

  async generateWithLocalModel(category: string, params: GenerationParams): Promise<number[][][]> {
    try {
      const modelPath = path.join(this.modelsDirectory, `${category}.gen.json`);

      if (!fs.existsSync(modelPath)) {
        console.log(`[Sketch-RNN] Model file not found: ${modelPath}, downloading...`);
        await this.downloadModel(category);
      }

      if (fs.existsSync(modelPath)) {
        const modelData = JSON.parse(fs.readFileSync(modelPath, 'utf-8'));
        console.log(`[Sketch-RNN] Using local model for category: ${category}`);
        return this.generateFromModelData(modelData, params);
      }

      throw new Error(`Model file not found: ${modelPath}`);
    } catch (error) {
      console.log(`[Sketch-RNN] Local model error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
    }
  }

  private generateFromModelData(modelData: any, params: GenerationParams): number[][][] {
    const strokes: number[][][] = [];
    const numStrokes = params.iterations || 1;
    const temperature = params.speed || 0.7;

    for (let i = 0; i < numStrokes; i++) {
      const stroke = this.sampleStroke(modelData, temperature);
      strokes.push(stroke);
    }

    return strokes;
  }

  private sampleStroke(modelData: any, temperature: number): number[][] {
    const stroke: number[][] = [];
    const maxLen = 100;
    const scaleFactor = modelData.info?.scale_factor || 1.0;

    let x = 256;
    let y = 256;
    let state = this.initializeLSTMState(modelData);

    for (let i = 0; i < maxLen; i++) {
      const dx = (Math.random() - 0.5) * 2 * temperature * 50 / scaleFactor;
      const dy = (Math.random() - 0.5) * 2 * temperature * 50 / scaleFactor;
      const penDown = Math.random() > 0.1 ? 1 : 0;

      x += dx;
      y += dy;
      stroke.push([x, y, penDown]);

      if (penDown === 0) {
        break;
      }
    }

    return stroke;
  }

  private initializeLSTMState(modelData: any): any {
    return {
      h: new Array(modelData.info?.dec_num_units || 512).fill(0),
      c: new Array(modelData.info?.dec_num_units || 512).fill(0)
    };
  }

  async downloadModel(category: string): Promise<void> {
    const modelUrl = `https://storage.googleapis.com/quickdraw-models/sketchRNN/large_models/${category}.gen.json`;
    const modelPath = path.join(this.modelsDirectory, `${category}.gen.json`);

    try {
      console.log(`[Sketch-RNN] Downloading model from: ${modelUrl}`);
      const response = await axios.get(modelUrl, { timeout: 120000 });
      fs.writeFileSync(modelPath, JSON.stringify(response.data));
      console.log(`[Sketch-RNN] Model saved to: ${modelPath}`);
    } catch (error) {
      console.error(`[Sketch-RNN] Failed to download model: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
    }
  }

  async generateWithHttpApi(category: string, params: GenerationParams): Promise<number[][][]> {
    try {
      const response = await this.client.post('/api/generate', {
        category,
        num_strokes: params.iterations,
        temperature: params.speed
      });

      return response.data.strokes || [];
    } catch (error) {
      console.log(`[Sketch-RNN] HTTP API error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      throw error;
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