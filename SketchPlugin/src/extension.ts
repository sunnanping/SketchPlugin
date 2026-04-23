import * as vscode from 'vscode';
import { SketchViewPanel } from './views/sketchView';
import { initializeAdapters, modelRegistry } from './ai';
import { HistoryManager } from './utils/historyManager';

export function activate(context: vscode.ExtensionContext) {
  console.log('SketchPlugin activated');

  initializeAdapters();
  const historyManager = new HistoryManager(context);

  // 初始化适配器
  setTimeout(() => {
    modelRegistry.getAllAdapters().forEach(async (adapter) => {
      try {
        const config = vscode.workspace.getConfiguration('sketchPlugin');
        const modelsConfig = config.get('aiModels', {} as Record<string, any>);
        const adapterConfig = modelsConfig[adapter.type] || { enabled: true };
        if (adapterConfig.enabled) {
          await adapter.initialize(adapterConfig);
          console.log(`[SketchPlugin] Initialized adapter: ${adapter.name}`);
        }
      } catch (error) {
        console.error(`[SketchPlugin] Failed to initialize adapter ${adapter.name}:`, error);
      }
    });
  }, 1000);

  context.subscriptions.push(
    vscode.commands.registerCommand('sketch.generate', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.generateSketch();
    }),
    vscode.commands.registerCommand('sketch.regenerate', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.regenerateSketch();
    }),
    vscode.commands.registerCommand('sketch.iterate', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.iterateSketch();
    }),
    vscode.commands.registerCommand('sketch.download', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.downloadSketch();
    }),
    vscode.commands.registerCommand('sketch.copy', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.copySketch();
    }),
    vscode.commands.registerCommand('sketch.insert', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.insertSketch();
    }),
    vscode.commands.registerCommand('sketch.settings', () => {
      vscode.commands.executeCommand('workbench.action.openSettings', 'sketchPlugin');
    }),
    vscode.commands.registerCommand('sketch.history', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.showHistory();
    }),
    vscode.commands.registerCommand('sketch.showPanel', () => {
      SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
    })
  );
}

export function deactivate() {
  console.log('SketchPlugin deactivated');
}
