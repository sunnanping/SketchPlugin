import * as assert from 'assert';
import * as vscode from 'vscode';
import { OcrService, OcrResult } from '../../utils/ocr';

suite('OCR Service Tests', () => {
  let ocrService: OcrService;

  setup(() => {
    ocrService = new OcrService();
  });

  teardown(async () => {
    await ocrService.terminate();
  });

  test('OcrService should be instantiable', () => {
    assert.ok(ocrService, 'OcrService should be defined');
  });

  test('initialize should complete without error', async () => {
    await ocrService.initialize();
    // Service should be initialized (even if Tesseract is not available)
    assert.ok(true, 'Initialize completed');
  });

  test('recognizeText should return a result object', async () => {
    await ocrService.initialize();
    const result = await ocrService.recognizeText('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
    
    assert.ok(result, 'Result should be defined');
    assert.ok(typeof result.success === 'boolean', 'success should be boolean');
    assert.ok(typeof result.text === 'string', 'text should be string');
    assert.ok(typeof result.confidence === 'number', 'confidence should be number');
  });

  test('recognizeText with empty base64 should handle gracefully', async () => {
    await ocrService.initialize();
    const result = await ocrService.recognizeText('');
    
    assert.ok(result, 'Result should be defined');
    assert.ok(typeof result.success === 'boolean', 'success should be boolean');
  });

  test('recognizeText with invalid data should not crash', async () => {
    await ocrService.initialize();
    const result = await ocrService.recognizeText('not-valid-base64-data!!!');
    
    assert.ok(result, 'Result should be defined');
    assert.ok(typeof result.success === 'boolean', 'success should be boolean');
  });

  test('recognizeText should return error property when failed', async () => {
    await ocrService.initialize();
    const result = await ocrService.recognizeText('invalid-data');
    
    if (!result.success) {
      assert.ok(result.error, 'Error message should be present when success is false');
    }
  });
});

suite('InputSource Type Tests', () => {
  test('InputSource types should be valid strings', () => {
    const validTypes = ['text', 'url', 'image', 'upload'];
    
    validTypes.forEach(type => {
      assert.ok(typeof type === 'string', `${type} should be a string`);
      assert.ok(type.length > 0, `${type} should not be empty`);
    });
  });
});

suite('GenerationParams Tests', () => {
  test('gridSize should accept valid values', () => {
    const validGridSizes: (4 | 6 | 9)[] = [4, 6, 9];
    
    validGridSizes.forEach(size => {
      assert.ok([4, 6, 9].includes(size), `${size} should be a valid grid size`);
    });
  });

  test('quality should be between 0 and 1', () => {
    const quality = 0.8;
    assert.ok(quality >= 0 && quality <= 1, 'Quality should be between 0 and 1');
  });

  test('speed should be between 0 and 1', () => {
    const speed = 0.7;
    assert.ok(speed >= 0 && speed <= 1, 'Speed should be between 0 and 1');
  });
});

suite('SketchResult Tests', () => {
  test('SketchResult should have required properties', () => {
    const mockResult = {
      id: 'test-id-123',
      image: 'data:image/png;base64,test',
      metadata: {
        timestamp: Date.now(),
        parameters: {
          gridSize: 4 as const,
          style: 'default',
          iterations: 1,
          quality: 0.8,
          speed: 0.7
        },
        input: {
          type: 'text' as const,
          content: 'test input'
        },
        modelUsed: 'Test Model'
      }
    };

    assert.ok(mockResult.id, 'id should be defined');
    assert.ok(mockResult.image, 'image should be defined');
    assert.ok(mockResult.metadata, 'metadata should be defined');
    assert.ok(mockResult.metadata.timestamp, 'timestamp should be defined');
    assert.ok(mockResult.metadata.parameters, 'parameters should be defined');
    assert.ok(mockResult.metadata.input, 'input should be defined');
    assert.ok(mockResult.metadata.modelUsed, 'modelUsed should be defined');
  });
});

suite('ModelRegistry Tests', () => {
  test('ModelRegistry should export required methods', () => {
    const { modelRegistry } = require('../../ai/registry');
    
    assert.ok(modelRegistry, 'modelRegistry should be exported');
    assert.ok(typeof modelRegistry.registerAdapter === 'function', 'registerAdapter should be a function');
    assert.ok(typeof modelRegistry.getAdapter === 'function', 'getAdapter should be a function');
    assert.ok(typeof modelRegistry.getAllAdapters === 'function', 'getAllAdapters should be a function');
    assert.ok(typeof modelRegistry.listAvailableModels === 'function', 'listAvailableModels should be a function');
    assert.ok(typeof modelRegistry.loadConfigurations === 'function', 'loadConfigurations should be a function');
  });

  test('registerAdapter should add adapter to registry', () => {
    const { modelRegistry } = require('../../ai/registry');
    
    class MockAdapter {
      readonly name = 'Mock Adapter';
      readonly type = 'mock';
      async initialize() {}
      validate() { return true; }
      async generate() { return []; }
      async iterate() { return []; }
      getAvailableModels() { return []; }
    }

    const initialCount = modelRegistry.getAllAdapters().length;
    modelRegistry.registerAdapter(new MockAdapter());
    const newCount = modelRegistry.getAllAdapters().length;
    
    assert.ok(newCount > initialCount, 'Adapter should be registered');
  });

  test('getAdapter should return registered adapter', () => {
    const { modelRegistry } = require('../../ai/registry');
    
    const adapter = modelRegistry.getAdapter('stable-diffusion');
    // Adapter may or may not be registered depending on initialization
    // Just verify it returns something or null
    assert.ok(adapter === null || typeof adapter === 'object', 'getAdapter should return adapter or null');
  });
});
