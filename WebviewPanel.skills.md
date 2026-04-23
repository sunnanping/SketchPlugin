# WebviewPanel 开发技能指南

## 概述

本指南总结了在将 WebviewViewProvider 技术替换为 WebviewPanel 技术过程中积累的经验和最佳实践，旨在帮助开发者提高类似项目的开发效率和治理水平。

## 核心概念

### WebviewPanel vs WebviewViewProvider

| 特性 | WebviewPanel | WebviewViewProvider |
|------|-------------|---------------------|
| 生命周期 | 由命令触发创建，可手动关闭 | 随视图容器加载，自动管理 |
| 灵活性 | 更高，可控制显示位置和大小 | 较低，受视图容器限制 |
| 状态管理 | 需要手动管理状态 | 由 VS Code 自动管理 |
| 适用场景 | 临时任务，用户主动触发 | 常驻视图，持续显示 |

## 替换策略

### 1. 架构设计

**核心原则**：
- 采用静态工厂方法创建面板
- 使用单例模式管理面板实例
- 实现面板状态的持久化

**示例代码**：
```typescript
export class SketchViewPanel {
  public static currentPanel: SketchViewPanel | undefined;
  private readonly _panel: vscode.WebviewPanel;
  
  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri, modelRegistry: ModelRegistry, historyManager: HistoryManager) {
    this._panel = panel;
    // 初始化逻辑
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
}
```

### 2. 命令注册

**最佳实践**：
- 为每个功能创建单独的命令
- 在 `package.json` 中配置所有命令的激活事件
- 添加 `onStartupFinished` 作为后备激活事件

**示例配置**：
```json
"activationEvents": [
  "onStartupFinished",
  "onCommand:sketch.generate",
  "onCommand:sketch.showPanel"
],
"contributes": {
  "commands": [
    {
      "command": "sketch.generate",
      "title": "Generate Sketch"
    },
    {
      "command": "sketch.showPanel",
      "title": "Show Sketch Panel"
    }
  ]
}
```

### 3. 插件激活

**关键技巧**：
- 激活函数必须同步完成，避免异步操作
- 复杂初始化任务应延迟执行
- 确保所有依赖都正确初始化

**示例代码**：
```typescript
export function activate(context: vscode.ExtensionContext) {
  console.log('SketchPlugin activated');
  
  // 同步初始化
  initializeAdapters();
  const historyManager = new HistoryManager(context);
  
  // 延迟初始化适配器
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
  
  // 注册命令
  context.subscriptions.push(
    vscode.commands.registerCommand('sketch.generate', () => {
      const panel = SketchViewPanel.createOrShow(context.extensionUri, modelRegistry, historyManager);
      panel.generateSketch();
    })
  );
}
```

### 4. 依赖管理

**注意事项**：
- 确保所有依赖都被正确打包
- 避免在 `.vscodeignore` 中排除必要的依赖
- 验证依赖是否正确安装

**打包配置**：
- 从 `.vscodeignore` 中移除 `node_modules` 排除规则
- 使用 `vsce package` 命令生成发布包
- 验证发布包中包含所有必要的依赖

### 5. 错误处理

**最佳实践**：
- 实现完善的错误处理机制
- 提供详细的错误信息
- 实现优雅降级策略
- 添加详细的日志输出

**示例代码**：
```typescript
async checkConnection(): Promise<{ connected: boolean; message: string }> {
  // 检查是否初始化
  if (!this.config) {
    return { connected: false, message: 'Adapter not initialized' };
  }
  
  if (this.useLocalModel) {
    return { connected: true, message: 'Using local Sketch-RNN model' };
  }
  
  try {
    const response = await this.client.get('/api/health', { timeout: 5000 });
    if (response.status === 200) {
      return { connected: true, message: 'Connected to Sketch-RNN service' };
    }
    return { connected: false, message: 'Unexpected response from Sketch-RNN service' };
  } catch (error) {
    const axiosError = error as AxiosError;
    if (axiosError.code === 'ECONNREFUSED') {
      return {
        connected: false,
        message: `Cannot connect to Sketch-RNN service at ${this.config.endpoint || 'default'}. Please check your configuration.`
      };
    }
    return {
      connected: false,
      message: `Connection failed: ${axiosError.message}`
    };
  }
}
```

### 6. 性能优化

**优化策略**：
- 优先使用轻量级模型
- 实现模型优先级排序
- 优化异步操作
- 减少网络依赖

**优先级实现**：
```typescript
listAvailableModels(): AIModelConfig[] {
  // 按照优先级排序：Sketch-RNN > Diffusers > Stable Diffusion WebUI
  const priorityOrder = ['sketch-rnn', 'diffusers', 'stable-diffusion'];
  
  return Array.from(this.configs.values()).sort((a, b) => {
    const priorityA = priorityOrder.indexOf(a.type);
    const priorityB = priorityOrder.indexOf(b.type);
    
    // 优先级高的排在前面
    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }
    
    // 同优先级下，启用的排在前面
    if (a.enabled !== b.enabled) {
      return a.enabled ? -1 : 1;
    }
    
    return 0;
  });
}
```

### 7. 配置管理

**配置策略**：
- 提供合理的默认配置
- 简化用户配置步骤
- 实现配置验证
- 提供详细的配置文档

**默认配置示例**：
```json
"sketchPlugin.aiModels": {
  "default": {
    "sketch-rnn": {
      "id": "sketch-rnn",
      "name": "Sketch-RNN",
      "type": "sketch-rnn",
      "enabled": true
    },
    "diffusers-local": {
      "id": "diffusers-local",
      "name": "Diffusers (Local)",
      "type": "diffusers",
      "enabled": false
    },
    "stable-diffusion-webui": {
      "id": "stable-diffusion-webui",
      "name": "Stable Diffusion WebUI",
      "type": "stable-diffusion",
      "endpoint": "http://127.0.0.1:7860",
      "enabled": false
    }
  }
}
```

## 常见问题及解决方案

### 1. 命令未找到错误

**问题**：执行命令时出现 "command not found" 错误

**解决方案**：
- 确保在 `package.json` 中配置了正确的 `activationEvents`
- 验证命令在 `extension.ts` 中正确注册
- 检查插件是否正确激活

### 2. 插件状态显示 "Not yet activated"

**问题**：插件状态一直显示为 "Not yet activated"

**解决方案**：
- 确保激活函数同步完成
- 避免在激活过程中执行异步操作
- 检查激活事件配置是否正确

### 3. 依赖模块缺失

**问题**：激活失败，提示缺少依赖模块

**解决方案**：
- 确保所有依赖都正确安装
- 从 `.vscodeignore` 中移除 `node_modules` 排除规则
- 验证发布包中包含所有必要的依赖

### 4. 适配器未初始化

**问题**：执行操作时出现 "Adapter not initialized" 错误

**解决方案**：
- 确保在插件激活后初始化适配器
- 检查初始化逻辑是否正确
- 添加初始化状态检查

### 5. 本地模型检测失败

**问题**：即使安装了本地模型，仍尝试使用远程 API

**解决方案**：
- 增强本地模型检测逻辑
- 确保本地模型优先使用
- 添加详细的日志输出

## 开发工具和资源

### 推荐工具

1. **VS Code**：首选开发环境
2. **TypeScript**：类型安全的 JavaScript 超集
3. **ESLint**：代码质量检查工具
4. **Jest**：单元测试框架
5. **vsce**：VS Code 扩展发布工具

### 学习资源

1. **VS Code 扩展开发文档**：https://code.visualstudio.com/api
2. **WebviewPanel API 文档**：https://code.visualstudio.com/api/references/vscode-api#WebviewPanel
3. **TypeScript 文档**：https://www.typescriptlang.org/docs/
4. **VS Code 扩展示例**：https://github.com/microsoft/vscode-extension-samples

## 最佳实践总结

1. **架构设计**：采用静态工厂方法和单例模式管理 WebviewPanel
2. **命令注册**：为每个功能创建单独的命令，配置正确的激活事件
3. **插件激活**：确保激活函数同步完成，延迟执行复杂初始化任务
4. **依赖管理**：确保所有依赖都被正确打包，避免排除必要的依赖
5. **错误处理**：实现完善的错误处理机制，提供详细的错误信息
6. **性能优化**：优先使用轻量级模型，实现模型优先级排序
7. **配置管理**：提供合理的默认配置，简化用户配置步骤
8. **文档完善**：创建详细的开发和部署指南

## 结论

WebviewPanel 技术相比 WebviewViewProvider 提供了更大的灵活性和控制力，特别适合需要用户主动触发的功能。通过遵循本指南中的最佳实践，可以显著提高开发效率，减少常见问题的发生，确保插件的稳定性和用户体验。

---

**版本**：v1.0.0
**最后更新**：2026-04-23
