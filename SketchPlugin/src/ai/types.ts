export type InputSourceType = 'text' | 'url' | 'image' | 'upload';

export interface InputSource {
  type: InputSourceType;
  content: string;
}

export interface GenerationParams {
  gridSize: 4 | 6 | 9;
  style: string;
  styleStrength: number;
  iterations: number;
  quality: number;
  speed: number;
}

export interface SketchMetadata {
  timestamp: number;
  parameters: GenerationParams;
  input: InputSource;
  modelUsed: string;
}

export interface SketchResult {
  id: string;
  image: string;
  metadata: SketchMetadata;
}

export interface AIModelConfig {
  id: string;
  name: string;
  type: 'stable-diffusion' | 'diffusers' | 'sketch-rnn';
  endpoint?: string;
  apiKey?: string;
  enabled: boolean;
  models?: string[];
  webuiPath?: string;
  webuiPort?: number;
}

export interface AIModelAdapter {
  readonly name: string;
  readonly type: string;
  initialize(config: AIModelConfig): Promise<void>;
  validate(): boolean;
  checkConnection(): Promise<{ connected: boolean; message: string }>;
  generate(input: InputSource, params: GenerationParams): Promise<SketchResult[]>;
  iterate(baseSketch: SketchResult, params: GenerationParams): Promise<SketchResult[]>;
  getAvailableModels(): string[];
}

export interface ModelRegistry {
  registerAdapter(adapter: AIModelAdapter): void;
  getAdapter(type: string): AIModelAdapter | null;
  getAllAdapters(): AIModelAdapter[];
  listAvailableModels(): AIModelConfig[];
}
