import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { ModelRegistry, AIModelAdapter, InputSource, GenerationParams, SketchResult } from '../ai/types';

export class SketchViewProvider implements vscode.WebviewViewProvider {
  private _view?: vscode.WebviewView;
  private _extensionUri: vscode.Uri;
  private _modelRegistry: ModelRegistry;
  private _currentResults: SketchResult[] = [];
  private _selectedResult?: SketchResult;
  private _lastInput?: { input: InputSource; params: GenerationParams };
  private _context?: vscode.ExtensionContext;
  private _history: SketchResult[] = [];

  constructor(extensionUri: vscode.Uri, modelRegistry: ModelRegistry) {
    this._extensionUri = extensionUri;
    this._modelRegistry = modelRegistry;
  }

  setContext(context: vscode.ExtensionContext) {
    this._context = context;
    this._loadHistory();
  }

  private async _loadHistory() {
    if (!this._context) return;
    try {
      const historyPath = path.join(this._context.globalStorageUri.fsPath, 'history.json');
      if (fs.existsSync(historyPath)) {
        const data = fs.readFileSync(historyPath, 'utf-8');
        this._history = JSON.parse(data);
      }
    } catch (e) {
      console.log('No history found');
    }
  }

  private async _saveHistory() {
    if (!this._context) return;
    try {
      const storagePath = this._context.globalStorageUri.fsPath;
      if (!fs.existsSync(storagePath)) {
        fs.mkdirSync(storagePath, { recursive: true });
      }
      const historyPath = path.join(storagePath, 'history.json');
      const recentHistory = this._history.slice(-100);
      fs.writeFileSync(historyPath, JSON.stringify(recentHistory, null, 2));
    } catch (e) {
      console.error('Failed to save history:', e);
    }
  }

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this._extensionUri, 'media')
      ]
    };

    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async data => {
      console.log('Received message from webview:', data.type);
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
          this.handleDownload(data.payload);
          break;
        case 'copy':
          this.handleCopy(data.payload);
          break;
        case 'insert':
          this.handleInsert(data.payload);
          break;
        case 'useSelection':
          await this.handleUseSelection();
          break;
      }
    });

    console.log('SketchViewProvider resolved');
  }

  private async handleUseSelection(): Promise<void> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage('No active editor');
      return;
    }

    const selection = editor.selection;
    if (selection.isEmpty) {
      vscode.window.showWarningMessage('No text selected');
      return;
    }

    const selectedText = editor.document.getText(selection);
    if (selectedText.trim() === '') {
      vscode.window.showWarningMessage('Selected text is empty');
      return;
    }

    if (this._view) {
      this._view.webview.postMessage({
        type: 'setEditorText',
        payload: selectedText
      });
      vscode.window.showInformationMessage('Using selected text for generation');
    }
  }

  private async handleGenerate(payload: any): Promise<void> {
    try {
      console.log('Generating sketch with payload:', payload);
      
      const input: InputSource = {
        type: payload.inputType,
        content: payload.content
      };

      const params: GenerationParams = {
        gridSize: parseInt(payload.gridSize) as 4 | 6 | 9,
        style: payload.style || 'default',
        iterations: parseInt(payload.iterations) || 1,
        quality: parseFloat(payload.quality) || 0.8,
        speed: parseFloat(payload.speed) || 0.7
      };

      this._lastInput = { input, params };
      
      const adapter = this.getEnabledAdapter();
      
      if (adapter && adapter.validate()) {
        this._view?.webview.postMessage({ type: 'generating' });
        const results = await adapter.generate(input, params);
        this._currentResults = results;
      } else {
        this._currentResults = this.generateMockResults(params.gridSize, input, params);
      }
      
      this._history = [...this._history, ...this._currentResults];
      await this._saveHistory();
      
      this.sendResultsToWebview(this._currentResults);
      
      const modelUsed = this._currentResults[0]?.metadata?.modelUsed || 'Demo Model';
      vscode.window.showInformationMessage(`Generated ${this._currentResults.length} sketch(es) using ${modelUsed}`);
    } catch (error) {
      vscode.window.showErrorMessage(`Generation failed: ${error}`);
      console.error('Generation error:', error);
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

  private generateMockResults(count: number, input: InputSource, params: GenerationParams): SketchResult[] {
    const results: SketchResult[] = [];
    
    for (let i = 0; i < count; i++) {
      results.push({
        id: `mock-${Date.now()}-${i}`,
        image: this.createMockSketch(input.content, i),
        metadata: {
          timestamp: Date.now(),
          parameters: { ...params },
          input: { ...input },
          modelUsed: 'Demo Mock Model'
        }
      });
    }
    
    return results;
  }

  private createMockSketch(text: string, index: number): string {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
        <rect width="256" height="256" fill="#fdfdfd"/>
        <rect x="20" y="20" width="216" height="216" fill="none" stroke="#aaa" stroke-width="2" rx="8"/>
        
        <path d="M 60 80 Q 100 60 T 140 80 Q 180 100 T 196 140" fill="none" stroke="#333" stroke-width="3"/>
        <circle cx="80" cy="120" r="20" fill="none" stroke="#333" stroke-width="2"/>
        <circle cx="176" cy="120" r="20" fill="none" stroke="#333" stroke-width="2"/>
        <path d="M 100 160 Q 128 180 T 156 160" fill="none" stroke="#333" stroke-width="2"/>
        
        <text x="128" y="230" text-anchor="middle" fill="#666" font-family="Arial" font-size="16">Sketch ${index + 1}</text>
      </svg>
    `;
    
    return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  }

  private async handleRegenerate(): Promise<void> {
    if (!this._lastInput) {
      vscode.window.showInformationMessage('Generate a sketch first before regenerating');
      return;
    }

    try {
      const adapter = this.getEnabledAdapter();
      
      if (adapter && adapter.validate()) {
        this._view?.webview.postMessage({ type: 'generating' });
        this._currentResults = await adapter.generate(this._lastInput.input, this._lastInput.params);
      } else {
        this._currentResults = this.generateMockResults(
          this._lastInput.params.gridSize,
          this._lastInput.input,
          this._lastInput.params
        );
      }
      
      this.sendResultsToWebview(this._currentResults);
      vscode.window.showInformationMessage('Regenerated sketches');
    } catch (error) {
      vscode.window.showErrorMessage(`Regeneration failed: ${error}`);
    }
  }

  private async handleIterate(): Promise<void> {
    if (this._selectedResult) {
      try {
        const adapter = this.getEnabledAdapter();
        const newParams = { ...this._selectedResult.metadata.parameters, iterations: 1 };
        
        let newResults: SketchResult[];
        
        if (adapter && adapter.validate()) {
          newResults = await adapter.iterate(this._selectedResult, newParams);
        } else {
          newResults = this.generateMockResults(1, this._selectedResult.metadata.input, newParams);
        }
        
        this._currentResults = [...this._currentResults, ...newResults];
        this._history = [...this._history, ...newResults];
        await this._saveHistory();
        
        this.sendResultsToWebview(this._currentResults);
        vscode.window.showInformationMessage('Generated an additional sketch');
      } catch (error) {
        vscode.window.showErrorMessage(`Iteration failed: ${error}`);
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
      if (this._view) {
        this._view.webview.postMessage({
          type: 'selectionChanged',
          payload: { selectedId: resultId }
        });
      }
    }
  }

  private async handleDownload(payload?: any): Promise<void> {
    let resultToDownload: SketchResult | undefined;
    
    if (payload && payload.id) {
      resultToDownload = this._currentResults.find(r => r.id === payload.id);
    } else {
      resultToDownload = this._selectedResult;
    }

    if (resultToDownload) {
      const config = vscode.workspace.getConfiguration('sketchPlugin');
      const defaultOutputDir = config.get<string>('outputDirectory', '');
      
      const defaultUri = defaultOutputDir 
        ? vscode.Uri.file(path.join(defaultOutputDir, `sketch-${resultToDownload.id}.svg`))
        : vscode.Uri.file(`sketch-${resultToDownload.id}.svg`);
      
      const fileUri = await vscode.window.showSaveDialog({
        defaultUri,
        filters: {
          'Images': ['png', 'jpg', 'jpeg', 'svg']
        }
      });

      if (fileUri) {
        try {
          let buffer: Buffer;
          if (resultToDownload.image.startsWith('data:image/svg+xml')) {
            const svgData = resultToDownload.image.split(',')[1];
            buffer = Buffer.from(svgData, 'base64');
          } else {
            const imageData = resultToDownload.image.split(',')[1];
            buffer = Buffer.from(imageData, 'base64');
          }
          
          await vscode.workspace.fs.writeFile(fileUri, buffer);
          vscode.window.showInformationMessage(`Saved to ${fileUri.fsPath}`);
          
          if (config.get<boolean>('autoSave', false) && defaultOutputDir) {
            try {
              const autoSaveUri = vscode.Uri.file(path.join(defaultOutputDir, `sketch-${resultToDownload.id}.svg`));
              await vscode.workspace.fs.writeFile(autoSaveUri, buffer);
            } catch (err) {
              console.error('Auto save failed:', err);
            }
          }
        } catch (error) {
          vscode.window.showErrorMessage(`Failed to save: ${error}`);
        }
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to download');
    }
  }

  private async handleCopy(payload?: any): Promise<void> {
    let resultToCopy: SketchResult | undefined;
    
    if (payload && payload.id) {
      resultToCopy = this._currentResults.find(r => r.id === payload.id);
    } else {
      resultToCopy = this._selectedResult;
    }

    if (resultToCopy) {
      try {
        await vscode.env.clipboard.writeText(resultToCopy.image);
        vscode.window.showInformationMessage('Sketch copied to clipboard');
      } catch (error) {
        vscode.window.showErrorMessage(`Failed to copy: ${error}`);
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to copy');
    }
  }

  private async handleInsert(payload?: any): Promise<void> {
    let resultToInsert: SketchResult | undefined;
    
    if (payload && payload.id) {
      resultToInsert = this._currentResults.find(r => r.id === payload.id);
    } else {
      resultToInsert = this._selectedResult;
    }

    if (resultToInsert) {
      const editor = vscode.window.activeTextEditor;
      if (editor) {
        editor.edit(editBuilder => {
          const markdown = `![Sketch](${resultToInsert.image})`;
          editBuilder.insert(editor.selection.active, markdown);
        }).then(success => {
          if (success) {
            vscode.window.showInformationMessage('Sketch inserted');
          }
        });
      } else {
        vscode.window.showWarningMessage('No active editor');
      }
    } else {
      vscode.window.showInformationMessage('Please select a sketch to insert');
    }
  }

  private sendResultsToWebview(results: SketchResult[]): void {
    if (this._view) {
      this._view.webview.postMessage({
        type: 'results',
        payload: results
      });
    }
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
</head>
<body>
  <div class="container">
    <h1>Sketch Generator</h1>

    <div class="input-section">
      <h2>Input Source</h2>
      <div class="tabs">
        <button class="tab active" data-tab="text">Text</button>
        <button class="tab" data-tab="url">URL</button>
        <button class="tab" data-tab="image">Image Path</button>
        <button class="tab" data-tab="upload">Upload</button>
      </div>

      <div class="tab-content active" id="text">
        <textarea id="text-input" placeholder="Enter text to generate sketch..."></textarea>
      </div>

      <div class="tab-content" id="url">
        <input type="text" id="url-input" placeholder="Enter image URL...">
      </div>

      <div class="tab-content" id="image">
        <input type="text" id="image-input" placeholder="Enter local image path...">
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
        <label>Style</label>
        <input type="text" id="style-input" placeholder="Enter style..." value="default">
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

    <div class="actions">
      <button class="generate-btn" id="generate">Generate</button>
      <button class="action-btn" id="regenerate">Regenerate</button>
      <button class="action-btn" id="iterate">Iterate</button>
    </div>

    <div class="results-section">
      <h2>Results</h2>
      <div class="results-grid" id="results">
        <p>No results yet. Generate some sketches!</p>
      </div>
    </div>
  </div>

  <script src="${scriptUri}"></script>
</body>
</html>`;
  }

  public generateSketch() {
    vscode.window.showInformationMessage('Generating sketch...');
  }

  public regenerateSketch() {
    vscode.window.showInformationMessage('Regenerating sketch...');
  }

  public iterateSketch() {
    vscode.window.showInformationMessage('Iterating sketch...');
  }

  public downloadSketch() {
    vscode.window.showInformationMessage('Downloading sketch...');
  }

  public copySketch() {
    vscode.window.showInformationMessage('Copying sketch to clipboard...');
  }

  public insertSketch() {
    vscode.window.showInformationMessage('Inserting sketch...');
  }
}
