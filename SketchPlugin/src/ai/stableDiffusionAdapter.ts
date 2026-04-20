import axios, { AxiosError, AxiosInstance } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import * as vscode from 'vscode';
import * as net from 'net';
import * as child_process from 'child_process';
import * as path from 'path';
import {
  AIModelAdapter,
  AIModelConfig,
  GenerationParams,
  InputSource,
  SketchResult
} from './types';

export class StableDiffusionWebUIAdapter implements AIModelAdapter {
  readonly name = 'Stable Diffusion WebUI';
  readonly type = 'stable-diffusion';
  private config?: AIModelConfig;
  private client?: AxiosInstance;
  private _initialized = false;
  private _webuiProcess: child_process.ChildProcess | null = null;
  private _isStartingUp = false;
  private _startupCheckInterval: NodeJS.Timeout | null = null;
  private _webuiPath: string = '';
  private _webuiPort: number = 7860;
  private _currentEndpoint: string = 'http://127.0.0.1:7860';

  async initialize(config: AIModelConfig): Promise<void> {
    this.config = config;
    if (!config.endpoint) {
      throw new Error('Stable Diffusion WebUI endpoint is required. Please set the endpoint in settings.');
    }

    this._currentEndpoint = config.endpoint;
    const endpointUrl = new URL(config.endpoint);
    this._webuiPort = config.webuiPort || parseInt(endpointUrl.port) || 7860;

    const webuiConfig = vscode.workspace.getConfiguration('sketchPlugin').get<{ webuiPath: string; webuiPort: number }>('stableDiffusionWebUI', { webuiPath: '', webuiPort: 7860 });
    this._webuiPath = config.webuiPath || webuiConfig.webuiPath || '';
    if (config.webuiPort) {
      this._webuiPort = config.webuiPort;
    }

    this.client = axios.create({
      baseURL: config.endpoint,
      timeout: 180000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
    this._initialized = true;
  }

  validate(): boolean {
    return this._initialized && !!this.config?.endpoint;
  }

  private async checkPortListening(port: number, host: string = '127.0.0.1'): Promise<boolean> {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      socket.setTimeout(2000);
      socket.on('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.on('timeout', () => {
        socket.destroy();
        resolve(false);
      });
      socket.on('error', () => {
        socket.destroy();
        resolve(false);
      });
      socket.connect(port, host);
    });
  }

  private async waitForWebUI(port: number, timeoutMs: number = 300000): Promise<boolean> {
    const startTime = Date.now();
    const checkInterval = 3000;

    while (Date.now() - startTime < timeoutMs) {
      const isListening = await this.checkPortListening(port);
      if (isListening) {
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, checkInterval));
    }
    return false;
  }

  private async startWebUI(): Promise<void> {
    if (!this._webuiPath) {
      throw new Error('WebUI path is not configured. Please set the WebUI path in settings.');
    }

    const webuiDir = path.dirname(this._webuiPath);
    const isWindows = process.platform === 'win32';
    const launchScript = isWindows ? 'webui.bat' : 'webui.sh';
    const launchPath = path.join(webuiDir, launchScript);

    this._isStartingUp = true;
    vscode.window.showInformationMessage(`Starting Stable Diffusion WebUI from ${this._webuiPath}...`);

    try {
      this._webuiProcess = child_process.spawn(launchScript, ['--api', '--listen', '127.0.0.1', '--port', this._webuiPort.toString()], {
        cwd: webuiDir,
        detached: true,
        stdio: 'ignore',
        shell: isWindows
      });

      this._webuiProcess.unref();

      const started = await this.waitForWebUI(this._webuiPort, 300000);
      if (started) {
        vscode.window.showInformationMessage('Stable Diffusion WebUI started successfully');
      } else {
        vscode.window.showWarningMessage('Stable Diffusion WebUI may have failed to start. Please check the console.');
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to start WebUI: ${error}`);
    } finally {
      this._isStartingUp = false;
      this._webuiProcess = null;
    }
  }

  private async ensureWebUIRunning(): Promise<boolean> {
    if (this._isStartingUp) {
      vscode.window.showInformationMessage('WebUI is currently starting up, please wait...');
      return false;
    }

    const isListening = await this.checkPortListening(this._webuiPort);
    if (isListening) {
      return true;
    }

    await this.startWebUI();
    return this.waitForWebUI(this._webuiPort, 300000);
  }

  async checkConnection(): Promise<{ connected: boolean; message: string }> {
    if (!this.client || !this.config?.endpoint) {
      return { connected: false, message: 'Adapter not initialized' };
    }

    try {
      const response = await this.client.get('/sdapi/v1/options', { timeout: 5000 });
      if (response.status === 200) {
        return { connected: true, message: 'Connected to Stable Diffusion WebUI' };
      }
      return { connected: false, message: 'Unexpected response from Stable Diffusion WebUI' };
    } catch (error) {
      const axiosError = error as AxiosError;
      if (axiosError.code === 'ECONNREFUSED') {
        return {
          connected: false,
          message: `Cannot connect to ${this.config.endpoint}. Please ensure Stable Diffusion WebUI is running.`
        };
      }
      if (axiosError.code === 'ETIMEDOUT') {
        return {
          connected: false,
          message: `Connection to ${this.config.endpoint} timed out. Please check the endpoint address.`
        };
      }
      if (axiosError.response) {
        return {
          connected: false,
          message: `Stable Diffusion WebUI returned error: ${axiosError.response.status} ${axiosError.response.statusText}`
        };
      }
      return {
        connected: false,
        message: `Failed to connect: ${axiosError.message}`
      };
    }
  }

  private _buildPrompt(input: InputSource, params: GenerationParams): string {
    switch (input.type) {
      case 'text':
        return `${input.content}, sketch style, line drawing, ${params.style}`;
      case 'url':
      case 'image':
      case 'upload':
        return `sketch style, ${params.style}, line drawing`;
      default:
        return `sketch, ${params.style}`;
    }
  }

  private _buildPayload(prompt: string, params: GenerationParams, initImages?: string[]): object {
    const basePayload = {
      prompt,
      negative_prompt: 'photorealistic, realistic, 3d render, photograph',
      width: 512,
      height: 512,
      steps: Math.round(20 * params.quality),
      cfg_scale: 7.5,
      sampler_name: 'Euler a'
    };

    if (initImages && initImages.length > 0) {
      return {
        ...basePayload,
        init_images: initImages,
        denoising_strength: 1 - params.speed
      };
    }

    return basePayload;
  }

  private _createResult(imageData: string, input: InputSource, params: GenerationParams): SketchResult {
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

  async generate(input: InputSource, params: GenerationParams): Promise<SketchResult[]> {
    if (!this.validate()) {
      throw new Error('Stable Diffusion WebUI adapter is not enabled or endpoint is not configured. Please check your settings.');
    }

    console.log(`[StableDiffusionWebUI] Checking if WebUI is running on port ${this._webuiPort}...`);
    const isRunning = await this.ensureWebUIRunning();
    if (!isRunning) {
      console.error(`[StableDiffusionWebUI] WebUI is not running on port ${this._webuiPort}. Please start WebUI manually or configure the correct path.`);
      throw new Error(`Stable Diffusion WebUI is not running on port ${this._webuiPort}. Please start WebUI or configure the correct path in settings.`);
    }

    const connection = await this.checkConnection();
    if (!connection.connected) {
      throw new Error(connection.message);
    }

    try {
      const prompt = this._buildPrompt(input, params);
      const payload = this._buildPayload(prompt, params);

      const response = await this.client!.post('/sdapi/v1/txt2img', payload);
      const images = response.data.images || [];

      if (images.length === 0) {
        throw new Error('No images were generated. Please try again with different parameters.');
      }

      return images.map((imageData: string) => this._createResult(imageData, input, params));
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.code === 'ECONNREFUSED') {
          throw new Error(`Cannot connect to Stable Diffusion WebUI at ${this.config?.endpoint}. Please ensure Stable Diffusion WebUI is running.`);
        }
        if (axiosError.code === 'ETIMEDOUT') {
          throw new Error(`Connection to Stable Diffusion WebUI timed out. The service may be busy. Please try again.`);
        }
        if (axiosError.response) {
          const status = axiosError.response.status;
          const statusText = axiosError.response.statusText;
          if (status === 404) {
            throw new Error(`Stable Diffusion WebUI API not found. Please ensure you have the correct version of WebUI installed.`);
          }
          if (status === 503) {
            throw new Error(`Stable Diffusion WebUI is currently busy or loading a model. Please try again in a few moments.`);
          }
          throw new Error(`Stable Diffusion WebUI error: ${status} ${statusText}`);
        }
      }
      throw new Error(`Stable Diffusion generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async iterate(baseSketch: SketchResult, params: GenerationParams): Promise<SketchResult[]> {
    if (!this.validate()) {
      throw new Error('Stable Diffusion WebUI adapter is not enabled or endpoint is not configured. Please check your settings.');
    }

    console.log(`[StableDiffusionWebUI] Checking if WebUI is running on port ${this._webuiPort}...`);
    const isRunning = await this.ensureWebUIRunning();
    if (!isRunning) {
      console.error(`[StableDiffusionWebUI] WebUI is not running on port ${this._webuiPort}. Please start WebUI manually or configure the correct path.`);
      throw new Error(`Stable Diffusion WebUI is not running on port ${this._webuiPort}. Please start WebUI or configure the correct path in settings.`);
    }

    const connection = await this.checkConnection();
    if (!connection.connected) {
      throw new Error(connection.message);
    }

    try {
      const base64Image = baseSketch.image.split(',')[1];
      const prompt = this._buildPrompt(baseSketch.metadata.input, params);

      const payload = {
        prompt,
        negative_prompt: 'photorealistic, realistic, 3d render, photograph',
        init_images: [base64Image],
        denoising_strength: 1 - params.speed,
        width: 512,
        height: 512,
        steps: Math.round(20 * params.quality),
        cfg_scale: 7.5,
        sampler_name: 'Euler a'
      };

      const response = await this.client!.post('/sdapi/v1/img2img', payload);
      const images = response.data.images || [];

      if (images.length === 0) {
        throw new Error('No images were generated. Please try again with different parameters.');
      }

      return images.map((imageData: string) => this._createResult(imageData, baseSketch.metadata.input, params));
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        if (axiosError.code === 'ECONNREFUSED') {
          throw new Error(`Cannot connect to Stable Diffusion WebUI at ${this.config?.endpoint}. Please ensure Stable Diffusion WebUI is running.`);
        }
        if (axiosError.code === 'ETIMEDOUT') {
          throw new Error(`Connection to Stable Diffusion WebUI timed out. The service may be busy. Please try again.`);
        }
        throw new Error(`Stable Diffusion iteration failed: ${axiosError.message}`);
      }
      throw new Error(`Stable Diffusion iteration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  getAvailableModels(): string[] {
    return ['stable-diffusion-1.4', 'stable-diffusion-1.5', 'stable-diffusion-2.1', 'sd-webui-custom'];
  }
}
