# SketchPlugin 开发指南

## 目录
1. [开发环境搭建](#开发环境搭建)
2. [项目结构](#项目结构)
3. [核心架构](#核心架构)
4. [添加新的 AI 模型适配器](#添加新的-ai-模型适配器)
5. [扩展 UI 组件](#扩展-ui-组件)
6. [调试技巧](#调试技巧)
7. [打包与发布](#打包与发布)

---

## 开发环境搭建

### 1. 安装依赖工具
```bash
# 安装 Node.js (v18+)
# 下载: https://nodejs.org/

# 安装 VSCode Extension Generator
npm install -g yo generator-code

# 安装 TypeScript
npm install -g typescript

# 安装 VSCE (打包工具)
npm install -g @vscode/vsce
```

### 2. 克隆项目
```bash
cd SketchPlugin
npm install
```

### 3. 编译项目
```bash
# 编译
npm run compile

# 监听变化并自动编译
npm run watch
```

### 4. 启动调试
1. 在 VSCode 中打开项目
2. 按 `F5` 启动「扩展开发主机」窗口
3. 在新窗口中测试插件

---

## 项目结构

```
SketchPlugin/
├── src/
│   ├── extension.ts              # 插件入口
│   ├── views/
│   │   └── sketchView.ts         # 侧边栏视图
│   ├── ai/
│   │   ├── index.ts              # AI 模块导出
│   │   ├── types.ts              # 类型定义
│   │   ├── registry.ts           # 模型注册表
│   │   ├── stableDiffusionAdapter.ts   # Stable Diffusion 适配器
│   │   ├── diffusersAdapter.ts           # Diffusers 适配器
│   │   └── sketchRnnAdapter.ts            # Sketch-RNN 适配器
│   └── utils/                    # 工具函数（待实现）
├── media/
│   ├── main.js                   # Webview JS
│   ├── vscode.css                # VSCode 样式
│   └── reset.css                 # Reset 样式
├── resources/
│   └── icon.png                  # 插件图标
├── package.json                  # 项目配置
├── tsconfig.json                 # TypeScript 配置
└── README.md
```

---

## 核心架构

### 1. 分层架构

```
┌─────────────────────────────────┐
│   UI Layer (Webview)            │  ← 用户界面
├─────────────────────────────────┤
│   Core Logic Layer              │  ← 业务逻辑
├─────────────────────────────────┤
│   AI Model Adapter Layer        │  ← AI 模型适配
├─────────────────────────────────┤
│   External AI Services          │  ← 外部服务/本地模型
└─────────────────────────────────┘
```

### 2. 核心类与接口

#### `AIModelAdapter` 接口
所有 AI 模型适配器必须实现此接口：

```typescript
export interface AIModelAdapter {
  readonly name: string;
  readonly type: string;
  
  // 初始化适配器
  initialize(config: AIModelConfig): Promise<void>;
  
  // 验证适配器是否可用
  validate(): boolean;
  
  // 生成素描
  generate(input: InputSource, params: GenerationParams): Promise<SketchResult[]>;
  
  // 迭代优化素描
  iterate(baseSketch: SketchResult, params: GenerationParams): Promise<SketchResult[]>;
  
  // 获取可用模型列表
  getAvailableModels(): string[];
}
```

#### `ModelRegistry`
管理所有注册的适配器：

```typescript
export class ModelRegistryImpl implements ModelRegistry {
  private adapters: Map<string, AIModelAdapter> = new Map();
  
  // 注册适配器
  registerAdapter(adapter: AIModelAdapter): void;
  
  // 获取适配器
  getAdapter(type: string): AIModelAdapter | null;
}
```

---

## 添加新的 AI 模型适配器

### 步骤 1: 创建适配器类

在 `src/ai/` 目录下创建新文件，例如 `myModelAdapter.ts`：

```typescript
import * as vscode from 'vscode';
import { AIModelAdapter, AIModelConfig, InputSource, GenerationParams, SketchResult } from './types';
import { v4 as uuidv4 } from 'uuid';

export class MyModelAdapter implements AIModelAdapter {
  readonly name = 'My Model';
  readonly type = 'my-model';
  
  private config: AIModelConfig | null = null;
  
  async initialize(config: AIModelConfig): Promise<void> {
    this.config = config;
    // 初始化连接、加载模型等
    vscode.window.showInformationMessage(`${this.name} initialized`);
  }
  
  validate(): boolean {
    // 检查是否已正确初始化
    return this.config !== null && this.config.enabled;
  }
  
  async generate(input: InputSource, params: GenerationParams): Promise<SketchResult[]> {
    // 实现生成逻辑
    const results: SketchResult[] = [];
    
    for (let i = 0; i < params.gridSize; i++) {
      results.push({
        id: uuidv4(),
        image: 'base64_encoded_image_data', // 替换为实际生成的图片
        metadata: {
          timestamp: Date.now(),
          parameters: params,
          input: input,
          modelUsed: this.name
        }
      });
    }
    
    return results;
  }
  
  async iterate(baseSketch: SketchResult, params: GenerationParams): Promise<SketchResult[]> {
    // 实现迭代逻辑
    // 类似于 generate，但基于 baseSketch 进行优化
    return this.generate(baseSketch.metadata.input, params);
  }
  
  getAvailableModels(): string[] {
    return ['model-v1', 'model-v2'];
  }
}
```

### 步骤 2: 注册适配器

在 `src/ai/index.ts` 中添加：

```typescript
import { MyModelAdapter } from './myModelAdapter';

export function initializeAdapters(): void {
  // ... 现有适配器
  modelRegistry.registerAdapter(new MyModelAdapter());
  // ...
}
```

### 步骤 3: 添加默认配置

在 `src/ai/registry.ts` 的 `loadConfigurations()` 方法中添加默认配置：

```typescript
const defaultModels: AIModelConfig[] = [
  // ... 现有模型
  {
    id: 'my-model',
    name: 'My Model',
    type: 'my-model',
    enabled: false
  }
];
```

### 步骤 4: 更新 package.json（可选）

如果需要新的配置项，在 `package.json` 的 `contributes.configuration.properties` 中添加。

---

## 扩展 UI 组件

### 修改 Webview HTML

Webview 的 HTML 在 `src/views/sketchView.ts` 中通过字符串拼接生成：

```typescript
private getHtmlForWebview(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  // ...
  
  return `<!DOCTYPE html>
    <html lang="en">
    <head>
      <!-- ... -->
    </head>
    <body>
      <!-- 添加新的 UI 组件 -->
      <div class="my-new-component">
        <!-- 新组件内容 -->
      </div>
      <!-- ... -->
    </body>
    </html>`;
}
```

### 添加消息处理

在 `SketchViewProvider` 中添加 Webview 消息处理：

```typescript
this.disposables.push(
  webview.onDidReceiveMessage(
    async (message) => {
      switch (message.command) {
        case 'myNewAction':
          // 处理新操作
          break;
        // ...
      }
    },
    null,
    context.subscriptions
  )
);
```

### 添加 Webview JS

在 `media/main.js` 中添加前端逻辑：

```javascript
// 发送消息到扩展
function sendMyNewAction() {
  vscode.postMessage({
    command: 'myNewAction',
    data: { /* 数据 */ }
  });
}

// 接收来自扩展的消息
window.addEventListener('message', event => {
  const message = event.data;
  switch (message.command) {
    case 'myNewResponse':
      // 处理响应
      break;
  }
});
```

---

## 调试技巧

### 1. 查看日志
- VSCode 「帮助」→「切换开发人员工具」
- 或查看「输出」面板，选择「Log (Window)」

### 2. 调试 Webview
- 在 Webview 中右键 →「检查 Webview 元素」
- 打开开发者工具

### 3. 使用断点
- 在 TypeScript 代码中设置断点
- 按 `F5` 启动调试
- 在「扩展开发主机」窗口中操作

### 4. 日志输出
```typescript
console.log('Debug message');
vscode.window.showInformationMessage('Info message');
vscode.window.showWarningMessage('Warning message');
vscode.window.showErrorMessage('Error message');
```

---

## 打包与发布

### 1. 编译生产版本
```bash
npm run vscode:prepublish
```

### 2. 打包为 .vsix
```bash
vsce package
```
这会生成类似 `sketch-plugin-0.0.4.vsix` 的文件。

### 3. 本地测试安装
```bash
# 在 VSCode 中
# Ctrl+Shift+P → "Install from VSIX" → 选择生成的 .vsix 文件
```

### 4. 发布到 Marketplace（可选）
1. 创建 Azure DevOps 组织和发布者账号
2. 获取 Personal Access Token
3. 登录并发布：
```bash
vsce login <publisher-name>
vsce publish
```

---

## 代码规范

### 1. TypeScript
- 严格类型检查
- 使用 `async/await` 处理异步
- 避免 `any` 类型

### 2. 代码格式化
```bash
npm run lint
```

### 3. Git 提交信息格式
```
<type>(<scope>): <subject>

类型:
- feat: 新功能
- fix: 修复
- docs: 文档
- style: 格式
- refactor: 重构
- test: 测试
- chore: 构建/工具

示例:
feat(ai): add new MyModel adapter
fix(ui): resolve download issue
```

---

## 更多帮助
- VSCode 扩展文档：https://code.visualstudio.com/api
- 技术架构：[SketchPlugin-Technical-Architecture.md](./SketchPlugin-Technical-Architecture.md)
- 执行计划：[SketchPlugin-Execution-Plan.md](./SketchPlugin-Execution-Plan.md)
