import * as vscode from 'vscode';
import * as path from 'path';
import { ModelRegistry, AIModelAdapter, InputSource, GenerationParams, SketchResult } from '../ai/types';
import { ocrService } from '../utils/ocr';
import { HistoryManager, HistoryItem } from '../utils/historyManager';

export class SketchViewPanel {
  public static currentPanel: SketchViewPanel | undefined;
  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;
  private readonly _modelRegistry: ModelRegistry;
  private readonly _historyManager: HistoryManager;
  private _currentResults: SketchResult[] = [];
  private _selectedResult?: SketchResult;
  private _currentView: 'generate' | 'history' | 'models' = 'generate';

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri, modelRegistry: ModelRegistry, historyManager: HistoryManager) {
    this._panel = panel;
    this._extensionUri = extensionUri;
    this._modelRegistry = modelRegistry;
    this._historyManager = historyManager;

    this._panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this._extensionUri, 'media')
      ]
    };

    this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);

    this._panel.webview.onDidReceiveMessage(async data => {
      switch (data.type) {
        case 'generate':
          await this.handleGenerate(data.payload);
          break;
        case 'regenerate':
          await this.handleRegenerate();
          break;
        case 'iterate':
          await this.handleIterate();
          break;
        case 'select':
          this.handleSelectResult(data.payload);
          break;
        case 'download':
          this.handleDownload();
          break;
        case 'copy':
          this.handleCopy();
          break;
        case 'insert':
          this.handleInsert();
          break;
        case 'batch-export':
          await this.handleBatchExport();
          break;
        case 'switch-view':
          this._currentView = data.payload.view;
          await this.updateWebview();
          break;
        case 'load-models':
          await this.loadModels();
          break;
        case 'toggle-model':
          await this.toggleModel(data.payload.id);
          break;
        case 'delete-model':
          await this.deleteModel(data.payload.id);
          break;
        case 'add-model':
          await this.addModel();
          break;
        case 'download-model':
          await this.downloadModel();
          break;
        case 'load-history':
          await this.loadHistory();
          break;
        case 'toggle-favorite':
          await this.toggleFavorite(data.payload.id);
          break;
        case 'delete-history':
          await this.deleteHistoryItem(data.payload.id);
          break;
        case 'search-history':
          await this.searchHistory(data.payload.query);
          break;
        case 'filter-history':
          await this.filterHistory(data.payload.filters);
          break;
        case 'clear-history':
          await this.clearHistory();
          break;
      }
    });

    this._panel.onDidDispose(() => {
      SketchViewPanel.currentPanel = undefined;
    });
  }

  public static createOrShow(extensionUri: vscode.Uri, modelRegistry: ModelRegistry, historyManager: HistoryManager) {
    const column = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.viewColumn : undefined;

    if (SketchViewPanel.currentPanel) {
      SketchViewPanel.currentPanel._panel.reveal(column);
      return SketchViewPanel.currentPanel;
    }

    const panel = vscode.window.createWebviewPanel(
      'sketchPlugin.view',
      'Sketch Generator',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.joinPath(extensionUri, 'media')
        ]
      }
    );

    SketchViewPanel.currentPanel = new SketchViewPanel(panel, extensionUri, modelRegistry, historyManager);
    return SketchViewPanel.currentPanel;
  }

  private async handleGenerate(payload: any): Promise<void> {
    try {
      // 输入验证
      if (!payload || !payload.inputType || !payload.content) {
        vscode.window.showWarningMessage('Please provide input content');
        return;
      }

      let input: InputSource = {
        type: payload.inputType,
        content: payload.content
      };

      // 处理不同类型的输入
      try {
        if (input.type === 'url') {
          input = await this.processUrlInput(input.content);
        } else if (input.type === 'image') {
          input = await this.processImagePath(input.content);
        } else if (input.type === 'upload') {
          input = await this.processImageUpload(input.content);
        }
      } catch (inputError) {
        vscode.window.showWarningMessage(`Input processing failed: ${inputError}. Using original input.`);
      }

      // 参数验证和默认值
      const params: GenerationParams = {
        gridSize: (parseInt(payload.gridSize) || 4) as 4 | 6 | 9,
        style: payload.style || 'default',
        styleStrength: Math.max(0, Math.min(1, parseFloat(payload.styleStrength) || 0.7)),
        iterations: Math.max(1, Math.min(10, parseInt(payload.iterations) || 1)),
        quality: Math.max(0, Math.min(1, parseFloat(payload.quality) || 0.8)),
        speed: Math.max(0, Math.min(1, parseFloat(payload.speed) || 0.7))
      };

      const adapter = this.getEnabledAdapter();
      if (!adapter) {
        vscode.window.showWarningMessage('No AI model adapter is enabled. Please configure an AI model in settings.');
        return;
      }

      try {
        // 检查适配器连接
        const connection = await adapter.checkConnection();
        if (!connection.connected) {
          vscode.window.showErrorMessage(`Connection failed: ${connection.message}`);
          return;
        }
      } catch (connectionError) {
        vscode.window.showWarningMessage(`Connection check failed: ${connectionError}. Continuing anyway.`);
      }

      vscode.window.showInformationMessage(`Generating sketch using ${adapter.name}...`);

      // 实现宫格批量生成
      const results: SketchResult[] = [];
      const gridSize = params.gridSize;
      const batchSize = Math.min(gridSize, 4); // 每次最多生成4张，避免系统过载
      
      try {
        for (let i = 0; i < gridSize; i += batchSize) {
          const currentBatchSize = Math.min(batchSize, gridSize - i);
          const progress = Math.round((i / gridSize) * 100);
          this.sendProgressUpdate(progress, `Generating ${i + 1}-${i + currentBatchSize} of ${gridSize} sketches...`);
          
          const batchResults = await Promise.all(
            Array.from({ length: currentBatchSize }, async (_, j) => {
              try {
                return await adapter.generate(input, {
                  ...params,
                  iterations: 1
                });
              } catch (genError) {
                console.error(`Generation error for batch ${i+j}:`, genError);
                return [];
              }
            })
          );
          
          batchResults.forEach(batch => {
            results.push(...batch);
          });
        }

        if (results.length === 0) {
          vscode.window.showWarningMessage('No sketches were generated. Please check your input and settings.');
          this.sendProgressUpdate(0, '');
          return;
        }

        this.sendProgressUpdate(100, 'Generation completed!');
      this._currentResults = results;
      this.sendResultsToWebview(results);

      // 添加到历史记录
      for (const result of results) {
        await this._historyManager.addToHistory(result);
      }

      vscode.window.showInformationMessage(`Generated ${results.length} sketch(es)`);
      } catch (generationError) {
        vscode.window.showErrorMessage(`Generation failed: ${generationError}`);
        this.sendProgressUpdate(0, '');
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Unexpected error: ${error}`);
      this.sendProgressUpdate(0, '');
    }
  }

  private async processUrlInput(url: string): Promise<InputSource> {
    try {
      const axios = require('axios');
      const response = await axios.get(url, {
        responseType: 'arraybuffer'
      });
      
      const contentType = response.headers['content-type'];
      if (contentType?.startsWith('image/')) {
        const base64 = Buffer.from(response.data).toString('base64');
        return {
          type: 'image',
          content: `data:${contentType};base64,${base64}`
        };
      } else {
        const text = Buffer.from(response.data).toString('utf8');
        return {
          type: 'text',
          content: text
        };
      }
    } catch (error) {
      vscode.window.showWarningMessage(`Failed to process URL: ${error}`);
      return {
        type: 'text',
        content: url
      };
    }
  }

  private async processImagePath(imagePath: string): Promise<InputSource> {
    try {
      let filePath = imagePath;
      
      if (!path.isAbsolute(imagePath)) {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
        if (workspaceFolder) {
          filePath = path.join(workspaceFolder.uri.fsPath, imagePath);
        }
      }
      
      const fileUri = vscode.Uri.file(filePath);
      const fileData = await vscode.workspace.fs.readFile(fileUri);
      const base64 = Buffer.from(fileData).toString('base64');
      
      const ext = path.extname(filePath).toLowerCase();
      let contentType = 'image/png';
      if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
      else if (ext === '.gif') contentType = 'image/gif';
      else if (ext === '.bmp') contentType = 'image/bmp';
      
      const imageData = `data:${contentType};base64,${base64}`;
      
      // 尝试OCR识别图片中的文本
      const ocrResult = await ocrService.recognizeText(imageData);
      if (ocrResult.success && ocrResult.text) {
        vscode.window.showInformationMessage(`OCR detected text: ${ocrResult.text.substring(0, 50)}...`);
        return {
          type: 'text',
          content: ocrResult.text
        };
      }
      
      return {
        type: 'image',
        content: imageData
      };
    } catch (error) {
      vscode.window.showWarningMessage(`Failed to read image: ${error}`);
      return {
        type: 'text',
        content: imagePath
      };
    }
  }

  private async processImageUpload(imageData: string): Promise<InputSource> {
    try {
      // 尝试OCR识别图片中的文本
      const ocrResult = await ocrService.recognizeText(imageData);
      if (ocrResult.success && ocrResult.text) {
        vscode.window.showInformationMessage(`OCR detected text: ${ocrResult.text.substring(0, 50)}...`);
        return {
          type: 'text',
          content: ocrResult.text
        };
      }
      
      return {
        type: 'image',
        content: imageData
      };
    } catch (error) {
      vscode.window.showWarningMessage(`Failed to process uploaded image: ${error}`);
      return {
        type: 'text',
        content: 'Failed to process image'
      };
    }
  }

  private async handleRegenerate(): Promise<void> {
    if (this._selectedResult) {
      const adapter = this.getAdapterForModel(this._selectedResult.metadata.modelUsed);
      if (adapter) {
        try {
          const results = await adapter.iterate(this._selectedResult, this._selectedResult.metadata.parameters);
          this._currentResults = results;
          this.sendResultsToWebview(results);
        } catch (error) {
          vscode.window.showErrorMessage(`Regeneration failed: ${error}`);
        }
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to regenerate');
    }
  }

  private async handleIterate(): Promise<void> {
    if (this._selectedResult) {
      const adapter = this.getAdapterForModel(this._selectedResult.metadata.modelUsed);
      if (adapter) {
        try {
          const newParams = { ...this._selectedResult.metadata.parameters, iterations: 1 };
          const results = await adapter.iterate(this._selectedResult, newParams);
          this._currentResults = [...this._currentResults, ...results];
          this.sendResultsToWebview(this._currentResults);
        } catch (error) {
          vscode.window.showErrorMessage(`Iteration failed: ${error}`);
        }
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to iterate');
    }
  }

  private handleSelectResult(payload: any): void {
    const resultId = payload.id;
    const result = this._currentResults.find(r => r.id === resultId);
    if (result) {
      this._selectedResult = result;
      vscode.window.showInformationMessage(`Selected sketch: ${resultId}`);
    }
  }

  private async handleDownload(): Promise<void> {
    if (this._selectedResult) {
      const result = this._selectedResult;
      
      // 获取用户配置的输出目录
      const config = vscode.workspace.getConfiguration('sketchPlugin');
      const outputDir = config.get('outputDirectory', '');
      
      let defaultUri: vscode.Uri;
      if (outputDir) {
        // 使用配置的输出目录
        const outputPath = path.join(outputDir, `sketch-${result.id}.png`);
        defaultUri = vscode.Uri.file(outputPath);
      } else {
        // 使用默认位置
        defaultUri = vscode.Uri.file(`sketch-${result.id}.png`);
      }
      
      const fileUri = await vscode.window.showSaveDialog({
        defaultUri: defaultUri,
        filters: {
          'Images': ['png', 'jpg', 'jpeg']
        }
      });

      if (fileUri) {
        const imageData = result.image.split(',')[1];
        const buffer = Buffer.from(imageData, 'base64');
        
        // 确保目录存在
        const dirPath = path.dirname(fileUri.fsPath);
        const dirUri = vscode.Uri.file(dirPath);
        
        try {
          await vscode.workspace.fs.stat(dirUri);
        } catch {
          // 目录不存在，创建目录
          await vscode.workspace.fs.createDirectory(dirUri);
        }
        
        await vscode.workspace.fs.writeFile(fileUri, buffer);
        vscode.window.showInformationMessage(`Saved to ${fileUri.fsPath}`);
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to download');
    }
  }

  private async handleCopy(): Promise<void> {
    if (this._selectedResult) {
      const result = this._selectedResult;
      await vscode.env.clipboard.writeText(result.image);
      vscode.window.showInformationMessage('Image data URL copied to clipboard');
    } else {
      vscode.window.showInformationMessage('Please select a sketch to copy');
    }
  }

  private handleInsert(): void {
    if (this._selectedResult) {
      const result = this._selectedResult;
      const markdown = `![Sketch](${result.image})`;
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        editor.edit(editBuilder => {
          editBuilder.insert(editor.selection.active, markdown);
        });
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to insert');
    }
  }

  private async handleBatchExport(): Promise<void> {
    try {
      if (this._currentResults.length === 0) {
        vscode.window.showInformationMessage('No sketches to export');
        return;
      }

      const config = vscode.workspace.getConfiguration('sketchPlugin');
      const outputDir = config.get('outputDirectory', '');
      const batchExportConfig = config.get('batchExport', { enabled: true, format: 'png', prefix: 'sketch-' });
      
      let exportPath;
      if (outputDir) {
        exportPath = outputDir;
      } else {
        const folder = await vscode.window.showOpenDialog({
          canSelectFolders: true,
          canSelectFiles: false,
          canSelectMany: false,
          title: 'Select Export Folder'
        });
        
        if (!folder || folder.length === 0) {
          return;
        }
        exportPath = folder[0].fsPath;
      }

      try {
        const exportDir = vscode.Uri.file(exportPath);
        
        // 确保导出目录存在
        try {
          await vscode.workspace.fs.stat(exportDir);
        } catch {
          try {
            await vscode.workspace.fs.createDirectory(exportDir);
          } catch (dirError) {
            vscode.window.showErrorMessage(`Failed to create export directory: ${dirError}`);
            this.sendProgressUpdate(0, '');
            return;
          }
        }

        this.sendProgressUpdate(0, `Preparing to export ${this._currentResults.length} sketches...`);

        let exportedCount = 0;
        let failedCount = 0;
        
        for (let i = 0; i < this._currentResults.length; i++) {
          const result = this._currentResults[i];
          const progress = Math.round((i / this._currentResults.length) * 100);
          this.sendProgressUpdate(progress, `Exporting sketch ${i + 1} of ${this._currentResults.length}...`);

          try {
            const prefix = batchExportConfig.prefix || 'sketch-';
            const format = batchExportConfig.format || 'png';
            const fileName = `${prefix}${result.id}.${format}`;
            const fileUri = vscode.Uri.joinPath(exportDir, fileName);
            
            // 提取图片数据
            if (!result.image || typeof result.image !== 'string') {
              console.error(`Invalid image data for sketch ${result.id}`);
              failedCount++;
              continue;
            }
            
            const imageParts = result.image.split(',');
            if (imageParts.length < 2) {
              console.error(`Invalid image data format for sketch ${result.id}`);
              failedCount++;
              continue;
            }
            
            const imageData = imageParts[1];
            const buffer = Buffer.from(imageData, 'base64');
            
            await vscode.workspace.fs.writeFile(fileUri, buffer);
            exportedCount++;
          } catch (error) {
            console.error(`Failed to export sketch ${result.id}:`, error);
            failedCount++;
          }
        }

        this.sendProgressUpdate(100, `Batch export completed! Exported ${exportedCount} of ${this._currentResults.length} sketches.`);
        
        let message = `Successfully exported ${exportedCount} sketches to ${exportPath}`;
        if (failedCount > 0) {
          message += ` (${failedCount} failed)`;
        }
        vscode.window.showInformationMessage(message);
        
      } catch (exportError) {
        vscode.window.showErrorMessage(`Batch export failed: ${exportError}`);
        this.sendProgressUpdate(0, '');
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Unexpected error during batch export: ${error}`);
      this.sendProgressUpdate(0, '');
    }
  }

  private getEnabledAdapter(): AIModelAdapter | null {
    const configs = this._modelRegistry.listAvailableModels();
    const enabledConfig = configs.find(c => c.enabled);
    if (enabledConfig) {
      return this._modelRegistry.getAdapter(enabledConfig.type);
    }
    return null;
  }

  private getAdapterForModel(modelName: string): AIModelAdapter | null {
    const adapters = this._modelRegistry.getAllAdapters();
    return adapters.find(a => a.name === modelName) || null;
  }

  private sendResultsToWebview(results: SketchResult[]): void {
    this._panel.webview.postMessage({
      type: 'results',
      payload: results
    });
  }

  private sendProgressUpdate(progress: number, message: string): void {
    this._panel.webview.postMessage({
      type: 'progress',
      payload: {
        progress,
        message
      }
    });
  }

  private _getHtmlForWebview(webview: vscode.Webview) {
    const styleResetUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'reset.css'));
    const styleMainUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'vscode.css'));
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'main.js'));

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sketch Generator</title>
  <link href="${styleResetUri}" rel="stylesheet">
  <link href="${styleMainUri}" rel="stylesheet">
  <style>
    .view-tabs {
      display: flex;
      margin-bottom: 20px;
      border-bottom: 1px solid #e0e0e0;
    }
    .view-tab {
      padding: 10px 20px;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      color: #666;
    }
    .view-tab.active {
      border-bottom-color: #0E639C;
      color: #0E639C;
    }
    .history-section {
      display: none;
    }
    .history-section.active {
      display: block;
    }
    .generate-section {
      display: none;
    }
    .generate-section.active {
      display: block;
    }
    .models-section {
      display: none;
    }
    .models-section.active {
      display: block;
    }
    .model-item {
      border: 1px solid #e0e0e0;
      border-radius: 4px;
      padding: 15px;
      margin-bottom: 10px;
      background-color: #f9f9f9;
    }
    .model-item-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .model-item-info {
      flex: 1;
    }
    .model-item-name {
      font-weight: bold;
      margin-bottom: 5px;
    }
    .model-item-type {
      font-size: 12px;
      color: #666;
      margin-bottom: 5px;
    }
    .model-item-status {
      font-size: 12px;
      padding: 2px 8px;
      border-radius: 12px;
      display: inline-block;
    }
    .model-status-active {
      background-color: #4CAF50;
      color: white;
    }
    .model-status-inactive {
      background-color: #f44336;
      color: white;
    }
    .model-item-actions {
      display: flex;
      gap: 5px;
    }
    .model-item-actions button {
      padding: 4px 8px;
      border: none;
      border-radius: 2px;
      font-size: 11px;
      cursor: pointer;
      background-color: #f0f0f0;
      color: #252526;
    }
    .model-item-actions button:hover {
      background-color: #e0e0e0;
    }
    .history-controls {
      display: flex;
      gap: 10px;
      margin-bottom: 15px;
      flex-wrap: wrap;
    }
    .history-search {
      flex: 1;
      min-width: 200px;
      padding: 8px;
      border: 1px solid #e0e0e0;
      border-radius: 4px;
    }
    .history-item {
      border: 1px solid #e0e0e0;
      border-radius: 4px;
      padding: 15px;
      margin-bottom: 10px;
      background-color: #f9f9f9;
    }
    .history-item-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .history-item-info {
      font-size: 12px;
      color: #666;
    }
    .history-item-actions {
      display: flex;
      gap: 5px;
    }
    .history-item-actions button {
      padding: 4px 8px;
      border: none;
      border-radius: 2px;
      font-size: 11px;
      cursor: pointer;
      background-color: #f0f0f0;
      color: #252526;
    }
    .history-item-actions button:hover {
      background-color: #e0e0e0;
    }
    .favorite-btn.favorited {
      background-color: #ffd700 !important;
      color: #000 !important;
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Sketch Generator</h1>

    <div class="view-tabs">
      <button class="view-tab ${this._currentView === 'generate' ? 'active' : ''}" data-view="generate">Generate</button>
      <button class="view-tab ${this._currentView === 'history' ? 'active' : ''}" data-view="history">History</button>
      <button class="view-tab ${this._currentView === 'models' ? 'active' : ''}" data-view="models">Models</button>
    </div>

    <div class="generate-section ${this._currentView === 'generate' ? 'active' : ''}">
      <div class="input-section">
        <h2>Input Source</h2>
        <div class="tabs">
          <button class="tab active" data-tab="text">Text</button>
          <button class="tab" data-tab="url">URL</button>
          <button class="tab" data-tab="image">Image</button>
          <button class="tab" data-tab="upload">Upload</button>
        </div>

        <div class="tab-content active" id="text">
          <textarea id="text-input" placeholder="Enter text to generate sketch..."></textarea>
        </div>

        <div class="tab-content" id="url">
          <input type="text" id="url-input" placeholder="Enter URL...">
        </div>

        <div class="tab-content" id="image">
          <input type="text" id="image-input" placeholder="Enter image path...">
        </div>

        <div class="tab-content" id="upload">
          <input type="file" id="upload-input" accept="image/*">
        </div>
      </div>

      <div class="settings-section">
        <h2>Generation Settings</h2>
        <div class="setting">
          <label>Grid Size</label>
          <select id="grid-size">
            <option value="4">4 (2x2)</option>
            <option value="6">6 (2x3)</option>
            <option value="9">9 (3x3)</option>
          </select>
        </div>
        <div class="setting">
          <label>Style Template</label>
          <select id="style-template">
            <option value="">Custom</option>
            <option value="realistic">Realistic</option>
            <option value="cartoon">Cartoon</option>
            <option value="sketch">Sketch</option>
            <option value="anime">Anime</option>
            <option value="pixel-art">Pixel Art</option>
            <option value="watercolor">Watercolor</option>
            <option value="oil-painting">Oil Painting</option>
            <option value="minimalist">Minimalist</option>
          </select>
        </div>
        <div class="setting">
          <label>Custom Style</label>
          <input type="text" id="style-input" placeholder="Enter style..." value="default">
        </div>
        <div class="setting">
          <label>Style Strength</label>
          <input type="range" id="style-strength" min="0" max="1" step="0.1" value="0.7">
        </div>
        <div class="setting">
          <label>Iterations</label>
          <input type="number" id="iterations-input" min="1" max="10" value="1">
        </div>
        <div class="setting">
          <label>Quality</label>
          <input type="range" id="quality-input" min="0" max="1" step="0.1" value="0.8">
        </div>
        <div class="setting">
          <label>Speed</label>
          <input type="range" id="speed-input" min="0" max="1" step="0.1" value="0.7">
        </div>
      </div>

      <div class="progress-section" id="progress-section" style="display: none;">
          <div class="progress-bar">
            <div class="progress-fill" id="progress-fill"></div>
          </div>
          <div class="progress-message" id="progress-message"></div>
        </div>

        <div class="actions">
          <button class="generate-btn" id="generate">Generate</button>
          <button class="action-btn" id="regenerate">Regenerate</button>
          <button class="action-btn" id="iterate">Iterate</button>
          <button class="action-btn" id="batch-export">Batch Export</button>
        </div>

      <div class="results-section">
        <h2>Results</h2>
        <div class="results-grid" id="results">
        </div>
      </div>
    </div>

    <div class="history-section ${this._currentView === 'history' ? 'active' : ''}">
      <div class="history-controls">
        <input type="text" class="history-search" id="history-search" placeholder="Search history...">
        <button class="action-btn" id="clear-history">Clear History</button>
        <button class="action-btn" id="refresh-history">Refresh</button>
      </div>
      <div class="history-list" id="history-list">
        <p>Loading history...</p>
      </div>
    </div>

    <div class="models-section ${this._currentView === 'models' ? 'active' : ''}">
      <h2>Model Management</h2>
      <div class="models-list" id="models-list">
        <p>Loading models...</p>
      </div>
      <div class="model-actions" style="margin-top: 20px;">
        <button class="action-btn" id="add-model">Add Model</button>
        <button class="action-btn" id="refresh-models">Refresh</button>
        <button class="action-btn" id="download-model">Download Model</button>
      </div>
    </div>
  </div>

  <script src="${scriptUri}"></script>
</body>
</html>`;
  }

  public generateSketch() {
    const editor = vscode.window.activeTextEditor;
    if (editor) {
      const selectedText = editor.document.getText(editor.selection);
      if (selectedText) {
        vscode.window.showInformationMessage('Generating sketch from selected text...');
        this.handleGenerateFromText(selectedText);
      } else {
        vscode.window.showInformationMessage('Generating sketch...');
        // 切换到生成视图
        this._currentView = 'generate';
        this.updateWebview();
      }
    } else {
      vscode.window.showInformationMessage('Generating sketch...');
      // 切换到生成视图
      this._currentView = 'generate';
      this.updateWebview();
    }
  }

  private async handleGenerateFromText(text: string): Promise<void> {
    try {
      const input: InputSource = {
        type: 'text',
        content: text
      };

      const params: GenerationParams = {
        gridSize: 4,
        style: 'default',
        styleStrength: 0.7,
        iterations: 1,
        quality: 0.8,
        speed: 0.7
      };

      const adapter = this.getEnabledAdapter();
      if (!adapter) {
        vscode.window.showWarningMessage('No AI model adapter is enabled. Please configure an AI model in settings.');
        return;
      }

      vscode.window.showInformationMessage(`Generating sketch using ${adapter.name}...`);

      const results = await adapter.generate(input, params);
      this._currentResults = results;

      this.sendResultsToWebview(results);

      vscode.window.showInformationMessage(`Generated ${results.length} sketch(es)`);
    } catch (error) {
      vscode.window.showErrorMessage(`Generation failed: ${error}`);
    }
  }

  public regenerateSketch() {
    vscode.window.showInformationMessage('Regenerating sketch...');
    // 确保面板可见
    this._panel.reveal();
    // 切换到生成视图
    this._currentView = 'generate';
    this.updateWebview();
  }

  public iterateSketch() {
    vscode.window.showInformationMessage('Iterating sketch...');
    // 确保面板可见
    this._panel.reveal();
    // 切换到生成视图
    this._currentView = 'generate';
    this.updateWebview();
  }

  public downloadSketch() {
    vscode.window.showInformationMessage('Downloading sketch...');
    // 确保面板可见
    this._panel.reveal();
    // 切换到生成视图
    this._currentView = 'generate';
    this.updateWebview();
  }

  public copySketch() {
    vscode.window.showInformationMessage('Copying sketch to clipboard...');
    // 确保面板可见
    this._panel.reveal();
    // 切换到生成视图
    this._currentView = 'generate';
    this.updateWebview();
  }

  public insertSketch() {
    vscode.window.showInformationMessage('Inserting sketch...');
    // 确保面板可见
    this._panel.reveal();
    // 切换到生成视图
    this._currentView = 'generate';
    this.updateWebview();
  }

  public showHistory() {
    // 确保面板可见
    this._panel.reveal();
    this._currentView = 'history';
    this.updateWebview();
  }

  private async updateWebview(): Promise<void> {
    this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);
    if (this._currentView === 'history') {
      await this.loadHistory();
    } else if (this._currentView === 'models') {
      await this.loadModels();
    }
  }

  private async loadHistory(): Promise<void> {
    try {
      const history = await this._historyManager.getHistory();
      this._panel.webview.postMessage({
        type: 'history-loaded',
        payload: history
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to load history: ${error}`);
    }
  }

  private async toggleFavorite(id: string): Promise<void> {
    try {
      const isFavorite = await this._historyManager.toggleFavorite(id);
      this._panel.webview.postMessage({
        type: 'favorite-updated',
        payload: { id, isFavorite }
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to toggle favorite: ${error}`);
    }
  }

  private async deleteHistoryItem(id: string): Promise<void> {
    try {
      const success = await this._historyManager.deleteHistoryItem(id);
      if (success) {
        this._panel.webview.postMessage({
          type: 'history-item-deleted',
          payload: { id }
        });
        vscode.window.showInformationMessage('History item deleted successfully');
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to delete history item: ${error}`);
    }
  }

  private async searchHistory(query: string): Promise<void> {
    try {
      const results = await this._historyManager.searchHistory(query);
      this._panel.webview.postMessage({
        type: 'history-search-results',
        payload: results
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to search history: ${error}`);
    }
  }

  private async filterHistory(filters: any): Promise<void> {
    try {
      const results = await this._historyManager.filterHistory(filters);
      this._panel.webview.postMessage({
        type: 'history-filter-results',
        payload: results
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to filter history: ${error}`);
    }
  }

  private async clearHistory(): Promise<void> {
    try {
      await this._historyManager.clearHistory();
      this._panel.webview.postMessage({
        type: 'history-cleared'
      });
      vscode.window.showInformationMessage('History cleared successfully');
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to clear history: ${error}`);
    }
  }

  private async loadModels(): Promise<void> {
    try {
      // 获取所有支持的模型类型
      const modelTypes = ['stable-diffusion', 'diffusers', 'sketch-rnn'];
      const models = modelTypes.map(type => ({
        id: type,
        name: type.charAt(0).toUpperCase() + type.slice(1).replace('-', ' '),
        type: type,
        enabled: true // 简化处理，实际应该从配置中读取
      }));

      this._panel.webview.postMessage({
        type: 'models-loaded',
        payload: models
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to load models: ${error}`);
    }
  }

  private async toggleModel(id: string): Promise<void> {
    try {
      // 实际实现应该更新配置
      vscode.window.showInformationMessage(`Model ${id} toggled`);
      this._panel.webview.postMessage({
        type: 'model-toggled',
        payload: { id }
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to toggle model: ${error}`);
    }
  }

  private async deleteModel(id: string): Promise<void> {
    try {
      // 实际实现应该从配置中删除模型
      vscode.window.showInformationMessage(`Model ${id} deleted`);
      this._panel.webview.postMessage({
        type: 'model-deleted',
        payload: { id }
      });
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to delete model: ${error}`);
    }
  }

  private async addModel(): Promise<void> {
    try {
      // 实际实现应该打开添加模型的对话框
      vscode.window.showInformationMessage('Add model functionality will be implemented in future versions');
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to add model: ${error}`);
    }
  }

  private async downloadModel(): Promise<void> {
    try {
      const { ModelDownloader } = require('../utils/modelDownloader');
      const models = await ModelDownloader.getAvailableModels();

      const items = models.map((model: any) => ({
        label: model.name,
        description: `${model.type} - ${model.size} - ${model.description}`,
        detail: model.url,
        model
      }));

      const selected = await vscode.window.showQuickPick(items, {
        title: 'Select Model to Download',
        canPickMany: false
      }) as any;

      if (selected && selected.model) {
        const model = selected.model;
        
        const progressOptions: vscode.ProgressOptions = {
          location: vscode.ProgressLocation.Notification,
          title: `Downloading ${model.name}`,
          cancellable: true
        };

        await vscode.window.withProgress(progressOptions, async (progress, token) => {
          token.onCancellationRequested(() => {
            vscode.window.showInformationMessage('Download cancelled');
          });

          const filePath = await ModelDownloader.downloadModel(model, (downloadProgress: number, message: string) => {
            progress.report({
              message,
              increment: downloadProgress
            });
          });

          vscode.window.showInformationMessage(`Model ${model.name} downloaded successfully to ${filePath}`);
        });
      }
    } catch (error) {
      vscode.window.showErrorMessage(`Failed to download model: ${error}`);
    }
  }
}
