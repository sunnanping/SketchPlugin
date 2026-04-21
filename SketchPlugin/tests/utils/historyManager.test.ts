import { HistoryManager, HistoryItem } from '../../src/utils/historyManager';

// 模拟 VS Code 扩展上下文
class MockExtensionContext {
  globalState = new MockMemento();
  workspaceState = new MockMemento();
  subscriptions: { dispose(): void }[] = [];
  extensionPath = '';
  extensionUri = { parse: () => ({}) };
  storagePath = '';
  logPath = '';
  storageUri = {};
  globalStorageUri = {};
  globalStoragePath = '';
  logUri = {};
  extensionMode = 'development';
  readonly extensionUriString: string = '';

  asAbsolutePath(relativePath: string): string {
    return relativePath;
  }
  createOutputChannel(name: string): any {
    return { name, append: () => {}, appendLine: () => {}, clear: () => {}, show: () => {}, hide: () => {}, dispose: () => {} };
  }
  createTerminal(options?: any): any {
    return { name: '', sendText: () => {}, show: () => {}, hide: () => {}, dispose: () => {} };
  }
  registerTreeDataProvider<T>(viewId: string, treeDataProvider: any): any {
    return { dispose: () => {} };
  }
  registerWebviewViewProvider(viewType: string, provider: any): any {
    return { dispose: () => {} };
  }
  registerCommand(command: string, callback: (...args: any[]) => any, thisArg?: any): any {
    return { dispose: () => {} };
  }
  environmentVariableCollection: any = { 
    replace: () => {}, 
    append: () => {}, 
    prepend: () => {}, 
    delete: () => {}, 
    clear: () => {},
    persistent: false,
    description: '',
    get: () => undefined,
    forEach: () => {},
    [Symbol.iterator]: () => ({ next: () => ({ done: true }) }),
    getScoped: () => ({})
  };
  secrets: any = { 
    get: async () => undefined, 
    store: async () => {}, 
    delete: async () => {},
    keys: async () => [],
    onDidChange: { subscribe: () => ({ dispose: () => {} }) }
  };
}

class MockMemento {
  private data: Record<string, any> = {};
  get<T>(key: string, defaultValue?: T): T | undefined {
    return this.data[key] ?? defaultValue;
  }
  async update(key: string, value: any): Promise<void> {
    this.data[key] = value;
  }
  keys(): readonly string[] {
    return Object.keys(this.data);
  }
  setKeysForSync(keys: readonly string[]): void {
    // Mock implementation
  }
}

describe('HistoryManager', () => {
  let historyManager: HistoryManager;
  let context: any;

  beforeEach(() => {
    context = new MockExtensionContext();
    historyManager = new HistoryManager(context);
  });

  describe('addToHistory', () => {
    it('should add a sketch to history', async () => {
      const sketch = {
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4 as 4 | 6 | 9,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text' as const,
            content: 'test input'
          },
          modelUsed: 'test-model'
        }
      };

      await historyManager.addToHistory(sketch);
      const history = await historyManager.getHistory();

      expect(history.length).toBe(1);
      expect(history[0].id).toBe(sketch.id);
      expect(history[0].sketch).toEqual(sketch);
      expect(history[0].isFavorite).toBe(false);
    });

    it('should limit history to MAX_HISTORY_ITEMS', async () => {
      // Add 101 items to exceed the limit
      for (let i = 0; i < 101; i++) {
        await historyManager.addToHistory({
          id: `test-id-${i}`,
          image: `data:image/png;base64,test-image-${i}`,
          metadata: {
            timestamp: Date.now(),
            parameters: {
              gridSize: 4,
              style: 'default',
              styleStrength: 0.7,
              iterations: 1,
              quality: 0.8,
              speed: 0.7
            },
            input: {
              type: 'text',
              content: `test input ${i}`
            },
            modelUsed: 'test-model'
          }
        });
      }

      const history = await historyManager.getHistory();
      expect(history.length).toBe(100); // Should be limited to 100
    });
  });

  describe('getHistory', () => {
    it('should return empty array when no history exists', async () => {
      const history = await historyManager.getHistory();
      expect(history).toEqual([]);
    });

    it('should return all history items', async () => {
      // Add multiple items
      for (let i = 0; i < 5; i++) {
        await historyManager.addToHistory({
          id: `test-id-${i}`,
          image: `data:image/png;base64,test-image-${i}`,
          metadata: {
            timestamp: Date.now(),
            parameters: {
              gridSize: 4,
              style: 'default',
              styleStrength: 0.7,
              iterations: 1,
              quality: 0.8,
              speed: 0.7
            },
            input: {
              type: 'text',
              content: `test input ${i}`
            },
            modelUsed: 'test-model'
          }
        });
      }

      const history = await historyManager.getHistory();
      expect(history.length).toBe(5);
    });
  });

  describe('getFavoriteHistory', () => {
    it('should return only favorite items', async () => {
      // Add items and mark some as favorite
      for (let i = 0; i < 5; i++) {
        await historyManager.addToHistory({
          id: `test-id-${i}`,
          image: `data:image/png;base64,test-image-${i}`,
          metadata: {
            timestamp: Date.now(),
            parameters: {
              gridSize: 4,
              style: 'default',
              styleStrength: 0.7,
              iterations: 1,
              quality: 0.8,
              speed: 0.7
            },
            input: {
              type: 'text',
              content: `test input ${i}`
            },
            modelUsed: 'test-model'
          }
        });
      }

      // Mark first two as favorite
      await historyManager.toggleFavorite('test-id-0');
      await historyManager.toggleFavorite('test-id-1');

      const favorites = await historyManager.getFavoriteHistory();
      expect(favorites.length).toBe(2);
      expect(favorites.every(item => item.isFavorite)).toBe(true);
    });
  });

  describe('toggleFavorite', () => {
    it('should toggle favorite status', async () => {
      await historyManager.addToHistory({
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input'
          },
          modelUsed: 'test-model'
        }
      });

      // Toggle to favorite
      let result = await historyManager.toggleFavorite('test-id-1');
      expect(result).toBe(true);

      // Toggle back to not favorite
      result = await historyManager.toggleFavorite('test-id-1');
      expect(result).toBe(false);
    });

    it('should return false for non-existent item', async () => {
      const result = await historyManager.toggleFavorite('non-existent-id');
      expect(result).toBe(false);
    });
  });

  describe('deleteHistoryItem', () => {
    it('should delete a history item', async () => {
      await historyManager.addToHistory({
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input'
          },
          modelUsed: 'test-model'
        }
      });

      let history = await historyManager.getHistory();
      expect(history.length).toBe(1);

      const result = await historyManager.deleteHistoryItem('test-id-1');
      expect(result).toBe(true);

      history = await historyManager.getHistory();
      expect(history.length).toBe(0);
    });

    it('should return false for non-existent item', async () => {
      const result = await historyManager.deleteHistoryItem('non-existent-id');
      expect(result).toBe(false);
    });
  });

  describe('clearHistory', () => {
    it('should clear all history', async () => {
      // Add multiple items
      for (let i = 0; i < 5; i++) {
        await historyManager.addToHistory({
          id: `test-id-${i}`,
          image: `data:image/png;base64,test-image-${i}`,
          metadata: {
            timestamp: Date.now(),
            parameters: {
              gridSize: 4,
              style: 'default',
              styleStrength: 0.7,
              iterations: 1,
              quality: 0.8,
              speed: 0.7
            },
            input: {
              type: 'text',
              content: `test input ${i}`
            },
            modelUsed: 'test-model'
          }
        });
      }

      let history = await historyManager.getHistory();
      expect(history.length).toBe(5);

      await historyManager.clearHistory();

      history = await historyManager.getHistory();
      expect(history.length).toBe(0);
    });
  });

  describe('searchHistory', () => {
    it('should search history by input content', async () => {
      // Add items with different input content
      await historyManager.addToHistory({
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image-1',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'cat drawing'
          },
          modelUsed: 'test-model'
        }
      });

      await historyManager.addToHistory({
        id: 'test-id-2',
        image: 'data:image/png;base64,test-image-2',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'dog drawing'
          },
          modelUsed: 'test-model'
        }
      });

      const results = await historyManager.searchHistory('cat');
      expect(results.length).toBe(1);
      expect(results[0].id).toBe('test-id-1');
    });

    it('should search history by style', async () => {
      // Add items with different styles
      await historyManager.addToHistory({
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image-1',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'cartoon',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input'
          },
          modelUsed: 'test-model'
        }
      });

      await historyManager.addToHistory({
        id: 'test-id-2',
        image: 'data:image/png;base64,test-image-2',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'realistic',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input'
          },
          modelUsed: 'test-model'
        }
      });

      const results = await historyManager.searchHistory('cartoon');
      expect(results.length).toBe(1);
      expect(results[0].id).toBe('test-id-1');
    });
  });

  describe('filterHistory', () => {
    it('should filter history by isFavorite', async () => {
      // Add items and mark some as favorite
      await historyManager.addToHistory({
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image-1',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input 1'
          },
          modelUsed: 'test-model'
        }
      });

      await historyManager.addToHistory({
        id: 'test-id-2',
        image: 'data:image/png;base64,test-image-2',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input 2'
          },
          modelUsed: 'test-model'
        }
      });

      // Mark first as favorite
      await historyManager.toggleFavorite('test-id-1');

      const favoriteResults = await historyManager.filterHistory({ isFavorite: true });
      expect(favoriteResults.length).toBe(1);
      expect(favoriteResults[0].id).toBe('test-id-1');

      const nonFavoriteResults = await historyManager.filterHistory({ isFavorite: false });
      expect(nonFavoriteResults.length).toBe(1);
      expect(nonFavoriteResults[0].id).toBe('test-id-2');
    });

    it('should filter history by model', async () => {
      // Add items with different models
      await historyManager.addToHistory({
        id: 'test-id-1',
        image: 'data:image/png;base64,test-image-1',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input 1'
          },
          modelUsed: 'stable-diffusion'
        }
      });

      await historyManager.addToHistory({
        id: 'test-id-2',
        image: 'data:image/png;base64,test-image-2',
        metadata: {
          timestamp: Date.now(),
          parameters: {
            gridSize: 4,
            style: 'default',
            styleStrength: 0.7,
            iterations: 1,
            quality: 0.8,
            speed: 0.7
          },
          input: {
            type: 'text',
            content: 'test input 2'
          },
          modelUsed: 'diffusers'
        }
      });

      const results = await historyManager.filterHistory({ model: 'stable' });
      expect(results.length).toBe(1);
      expect(results[0].id).toBe('test-id-1');
    });
  });
});
