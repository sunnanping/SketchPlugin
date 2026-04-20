import * as vscode from 'vscode';
import { SketchViewProvider } from './views/sketchView';
import { initializeAdapters, modelRegistry } from './ai';

export function activate(context: vscode.ExtensionContext): void {
  console.log('SketchPlugin activated');

  modelRegistry.setContext(context);
  initializeAdapters();

  const sketchViewProvider = new SketchViewProvider(context.extensionUri, modelRegistry);
  
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('sketchPlugin.view', sketchViewProvider)
  );

  const generateCommand = vscode.commands.registerCommand('sketch.generate', () => {
    console.log('sketch.generate command called');
    sketchViewProvider.generateSketch();
  });

  const regenerateCommand = vscode.commands.registerCommand('sketch.regenerate', () => {
    console.log('sketch.regenerate command called');
    sketchViewProvider.regenerateSketch();
  });

  const iterateCommand = vscode.commands.registerCommand('sketch.iterate', () => {
    console.log('sketch.iterate command called');
    sketchViewProvider.iterateSketch();
  });

  const downloadCommand = vscode.commands.registerCommand('sketch.download', () => {
    console.log('sketch.download command called');
    sketchViewProvider.downloadSketch();
  });

  const copyCommand = vscode.commands.registerCommand('sketch.copy', () => {
    console.log('sketch.copy command called');
    sketchViewProvider.copySketch();
  });

  const insertCommand = vscode.commands.registerCommand('sketch.insert', () => {
    console.log('sketch.insert command called');
    sketchViewProvider.insertSketch();
  });

  const settingsCommand = vscode.commands.registerCommand('sketch.settings', () => {
    console.log('sketch.settings command called');
    vscode.commands.executeCommand('workbench.action.openSettings', 'sketchPlugin');
  });

  context.subscriptions.push(
    generateCommand,
    regenerateCommand,
    iterateCommand,
    downloadCommand,
    copyCommand,
    insertCommand,
    settingsCommand
  );

  console.log('SketchPlugin commands registered');
}

export function deactivate(): void {
  console.log('SketchPlugin deactivated');
}
