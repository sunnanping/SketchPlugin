import { ModelDownloader, ModelInfo } from '../../src/utils/modelDownloader';
import * as fs from 'fs';
import * as path from 'path';

// 模拟 fs 模块
jest.mock('fs', () => ({
  existsSync: jest.fn(),
  mkdirSync: jest.fn(),
  createWriteStream: jest.fn(() => ({
    write: jest.fn(),
    end: jest.fn(),
    close: jest.fn(),
    on: jest.fn((event, callback) => {
      if (event === 'finish') {
        setTimeout(callback, 10);
      }
      return { on: jest.fn() };
    })
  })),
  unlinkSync: jest.fn()
}));

// 模拟 https 模块
jest.mock('https', () => ({
  get: jest.fn((url: string, callback: Function) => {
    const mockResponse: any = {
      pipe: jest.fn(),
      on: jest.fn((event: string, callback: Function): any => {
        if (event === 'data') {
          // Simulate data chunks
          callback(Buffer.from('test data'));
        }
        return mockResponse;
      }),
      headers: {
        'content-length': '100'
      }
    };
    callback(mockResponse);
    return {
      on: jest.fn()
    };
  })
}));

describe('ModelDownloader', () => {
  beforeEach(() => {
    // 清除所有模拟的调用
    jest.clearAllMocks();
  });

  describe('getAvailableModels', () => {
    it('should return a list of available models', async () => {
      const models = await ModelDownloader.getAvailableModels();
      
      expect(Array.isArray(models)).toBe(true);
      expect(models.length).toBeGreaterThan(0);
      
      models.forEach(model => {
        expect(model).toHaveProperty('id');
        expect(model).toHaveProperty('name');
        expect(model).toHaveProperty('type');
        expect(model).toHaveProperty('url');
        expect(model).toHaveProperty('size');
        expect(model).toHaveProperty('description');
        expect(model).toHaveProperty('version');
      });
    });
  });

  describe('getModelPath', () => {
    it('should return the path for a valid model', async () => {
      const models = await ModelDownloader.getAvailableModels();
      const testModel = models[0];
      
      const modelPath = await ModelDownloader.getModelPath(testModel.id);
      expect(modelPath).toBeTruthy();
      expect(modelPath).toContain('models');
      expect(modelPath).toContain(path.basename(testModel.url));
    });

    it('should return empty string for invalid model', async () => {
      const modelPath = await ModelDownloader.getModelPath('invalid-model-id');
      expect(modelPath).toBe('');
    });
  });

  describe('isModelInstalled', () => {
    it('should return true if model is installed', async () => {
      // Mock fs.existsSync to return true
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      
      const models = await ModelDownloader.getAvailableModels();
      const testModel = models[0];
      
      const isInstalled = await ModelDownloader.isModelInstalled(testModel.id);
      expect(isInstalled).toBe(true);
    });

    it('should return false if model is not installed', async () => {
      // Mock fs.existsSync to return false
      (fs.existsSync as jest.Mock).mockReturnValue(false);
      
      const models = await ModelDownloader.getAvailableModels();
      const testModel = models[0];
      
      const isInstalled = await ModelDownloader.isModelInstalled(testModel.id);
      expect(isInstalled).toBe(false);
    });
  });

  describe('installModel', () => {
    it('should return existing path if model is already installed', async () => {
      // Mock fs.existsSync to return true
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      
      const models = await ModelDownloader.getAvailableModels();
      const testModel = models[0];
      
      const modelPath = await ModelDownloader.installModel(testModel.id, () => {});
      expect(modelPath).toBeTruthy();
    });

    it('should download model if not installed', async () => {
      // Mock fs.existsSync to return false first, then true
      (fs.existsSync as jest.Mock).mockReturnValueOnce(false).mockReturnValueOnce(true);
      (fs.mkdirSync as jest.Mock).mockReturnValue(undefined);
      
      const models = await ModelDownloader.getAvailableModels();
      const testModel = models[0];
      
      const progressCallback = jest.fn();
      const modelPath = await ModelDownloader.installModel(testModel.id, progressCallback);
      
      expect(modelPath).toBeTruthy();
      expect(progressCallback).toHaveBeenCalled();
    });

    it('should throw error for invalid model', async () => {
      await expect(ModelDownloader.installModel('invalid-model-id', () => {})).rejects.toThrow('Model invalid-model-id not found');
    });
  });

  describe('downloadModel', () => {
    it('should download a model successfully', async () => {
      const models = await ModelDownloader.getAvailableModels();
      const testModel = models[0];
      
      (fs.existsSync as jest.Mock).mockReturnValue(false);
      (fs.mkdirSync as jest.Mock).mockReturnValue(undefined);
      
      const progressCallback = jest.fn();
      const filePath = await ModelDownloader.downloadModel(testModel, progressCallback);
      
      expect(filePath).toBeTruthy();
      expect(progressCallback).toHaveBeenCalledWith(0, expect.any(String));
      expect(progressCallback).toHaveBeenCalledWith(100, expect.any(String));
    });
  });
});
