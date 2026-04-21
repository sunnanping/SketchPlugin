import * as vscode from 'vscode';
import { SketchResult } from '../ai/types';

export interface HistoryItem {
  id: string;
  sketch: SketchResult;
  timestamp: number;
  isFavorite: boolean;
  tags?: string[];
  note?: string;
}

export class HistoryManager {
  private static readonly STORAGE_KEY = 'sketchPlugin.history';
  private static readonly MAX_HISTORY_ITEMS = 100;
  private context: vscode.ExtensionContext;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
  }

  async addToHistory(sketch: SketchResult): Promise<void> {
    const history = await this.getHistory();
    
    const historyItem: HistoryItem = {
      id: sketch.id,
      sketch,
      timestamp: Date.now(),
      isFavorite: false
    };

    // 添加到历史记录开头
    history.unshift(historyItem);

    // 限制历史记录数量
    if (history.length > HistoryManager.MAX_HISTORY_ITEMS) {
      history.splice(HistoryManager.MAX_HISTORY_ITEMS);
    }

    await this.saveHistory(history);
  }

  async getHistory(): Promise<HistoryItem[]> {
    const history = this.context.globalState.get<HistoryItem[]>(HistoryManager.STORAGE_KEY);
    return history || [];
  }

  async getFavoriteHistory(): Promise<HistoryItem[]> {
    const history = await this.getHistory();
    return history.filter(item => item.isFavorite);
  }

  async toggleFavorite(id: string): Promise<boolean> {
    const history = await this.getHistory();
    const item = history.find(item => item.id === id);
    
    if (item) {
      item.isFavorite = !item.isFavorite;
      await this.saveHistory(history);
      return item.isFavorite;
    }
    
    return false;
  }

  async deleteHistoryItem(id: string): Promise<boolean> {
    const history = await this.getHistory();
    const initialLength = history.length;
    const filteredHistory = history.filter(item => item.id !== id);
    
    if (filteredHistory.length < initialLength) {
      await this.saveHistory(filteredHistory);
      return true;
    }
    
    return false;
  }

  async clearHistory(): Promise<void> {
    await this.saveHistory([]);
  }

  async searchHistory(query: string): Promise<HistoryItem[]> {
    const history = await this.getHistory();
    const lowerQuery = query.toLowerCase();
    
    return history.filter(item => {
      const inputContent = item.sketch.metadata.input.content.toLowerCase();
      const style = item.sketch.metadata.parameters.style.toLowerCase();
      const modelUsed = item.sketch.metadata.modelUsed.toLowerCase();
      
      return (
        inputContent.includes(lowerQuery) ||
        style.includes(lowerQuery) ||
        modelUsed.includes(lowerQuery)
      );
    });
  }

  async filterHistory(filters: {
    model?: string;
    style?: string;
    dateFrom?: number;
    dateTo?: number;
    isFavorite?: boolean;
  }): Promise<HistoryItem[]> {
    let history = await this.getHistory();
    
    if (filters.isFavorite !== undefined) {
      history = history.filter(item => item.isFavorite === filters.isFavorite);
    }
    
    if (filters.model) {
      history = history.filter(item => 
        item.sketch.metadata.modelUsed.toLowerCase().includes(filters.model!.toLowerCase())
      );
    }
    
    if (filters.style) {
      history = history.filter(item => 
        item.sketch.metadata.parameters.style.toLowerCase().includes(filters.style!.toLowerCase())
      );
    }
    
    if (filters.dateFrom) {
      history = history.filter(item => item.timestamp >= filters.dateFrom!);
    }
    
    if (filters.dateTo) {
      history = history.filter(item => item.timestamp <= filters.dateTo!);
    }
    
    return history;
  }

  private async saveHistory(history: HistoryItem[]): Promise<void> {
    await this.context.globalState.update(HistoryManager.STORAGE_KEY, history);
  }
}
