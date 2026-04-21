import * as vscode from 'vscode';
import { SketchViewProvider } from './views/sketchView';
import { initializeAdapters, modelRegistry } from './ai';
import { HistoryManager } from './utils/historyManager';

export function activate(context: vscode.ExtensionContext) {
  console.log('SketchPlugin activated');

  initializeAdapters();
  const historyManager = new HistoryManager(context);

  const sketchViewProvider = new SketchViewProvider(context.extensionUri, modelRegistry, historyManager);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('sketchPlugin.view', sketchViewProvider)
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('sketch.generate', () => {
      sketchViewProvider.generateSketch();
    }),
    vscode.commands.registerCommand('sketch.regenerate', () => {
      sketchViewProvider.regenerateSketch();
    }),
    vscode.commands.registerCommand('sketch.iterate', () => {
      sketchViewProvider.iterateSketch();
    }),
    vscode.commands.registerCommand('sketch.download', () => {
      sketchViewProvider.downloadSketch();
    }),
    vscode.commands.registerCommand('sketch.copy', () => {
      sketchViewProvider.copySketch();
    }),
    vscode.commands.registerCommand('sketch.insert', () => {
      sketchViewProvider.insertSketch();
    }),
    vscode.commands.registerCommand('sketch.settings', () => {
      vscode.commands.executeCommand('workbench.action.openSettings', 'sketchPlugin');
    }),
    vscode.commands.registerCommand('sketch.history', () => {
      sketchViewProvider.showHistory();
    })
  );
}

export function deactivate() {
  console.log('SketchPlugin deactivated');
}
