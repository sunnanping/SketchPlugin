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

## WebviewPanel 替换 WebviewViewProvider

### 问题清单

| 问题编号 | 问题描述 | 现象 | AI 思考 | 分析结果 | 采取的技术手段 |
|---------|---------|------|---------|---------|---------------|
| 1 | 命令未找到错误 | 执行命令时出现 "command not found" 错误 | 命令注册可能存在问题，或者插件未正确激活 | 插件激活事件配置错误，导致插件未正确激活 | 修改 `package.json` 中的 `activationEvents`，添加所有命令的激活事件 |
| 2 | 插件状态显示 "Not yet activated" | 扩展面板中插件状态显示为 "Not yet activated" | 插件激活过程可能存在异步操作阻塞 | 模型初始化过程中的异步操作导致激活失败 | 移除 `registry.ts` 中可能导致激活失败的异步操作，在插件激活后延迟初始化 |
| 3 | 依赖模块缺失 | 激活失败，提示 "Cannot find module 'axios'" | 依赖模块未正确打包到发布包中 | `.vscodeignore` 文件排除了 `node_modules`，导致依赖缺失 | 从 `.vscodeignore` 中移除 `node_modules` 排除规则 |
| 4 | 适配器未初始化 | 执行生成操作时出现 "Adapter not initialized" 错误 | 适配器初始化逻辑存在问题 | 插件激活后适配器未正确初始化 | 在 `extension.ts` 中添加适配器初始化逻辑，确保插件激活后初始化所有启用的适配器 |
| 5 | 本地模型检测失败 | 即使安装了本地模型，仍尝试使用远程 API | 本地模型检测逻辑存在问题 | 适配器未正确检测本地模型状态 | 增强本地模型检测逻辑，确保本地模型优先使用 |
| 6 | 优先级逻辑缺失 | 模型使用顺序不符合预期 | 缺少明确的模型优先级逻辑 | 没有实现按优先级使用模型的逻辑 | 在 `registry.ts` 中实现模型优先级排序，确保按照 Sketch-RNN > Diffusers > Stable Diffusion WebUI 的顺序使用 |
| 7 | 配置复杂性 | 用户配置步骤繁琐 | 配置项过多，默认配置不合理 | 默认配置未启用最适合本地使用的模型 | 优化默认配置，启用 Sketch-RNN 作为默认模型，简化用户配置 |
| 8 | 错误处理不完善 | 错误信息不明确 | 错误处理逻辑简单，缺乏详细的错误信息 | 错误信息不够具体，难以排查问题 | 增强错误处理，提供更详细的错误信息和处理建议 |

### 现象

1. **命令未找到错误**：在命令面板中执行 Sketch 相关命令时，出现 "command not found" 错误，即使命令在命令面板中显示。

2. **插件状态显示 "Not yet activated"**：在扩展面板中，插件状态一直显示为 "Not yet activated"，无法正常使用。

3. **依赖模块缺失**：插件激活时失败，提示缺少必要的依赖模块，如 "Cannot find module 'axios'"。

4. **适配器未初始化**：执行生成操作时，出现 "Adapter not initialized" 错误，无法使用 AI 模型。

5. **本地模型检测失败**：即使安装了本地模型，插件仍尝试使用远程 API，导致网络依赖。

6. **优先级逻辑缺失**：模型使用顺序不符合预期，没有按照轻量级优先的原则选择模型。

7. **配置复杂性**：用户需要进行复杂的配置才能使用插件，降低了用户体验。

8. **错误处理不完善**：错误信息不明确，用户难以理解和解决问题。

### AI 思考

1. **命令未找到错误**：
   - 可能的原因：命令注册失败、插件未激活、激活事件配置错误
   - 需要检查 `extension.ts` 中的命令注册逻辑和 `package.json` 中的 `activationEvents` 配置

2. **插件状态显示 "Not yet activated"**：
   - 可能的原因：插件激活过程中存在异步操作、激活事件配置错误、初始化失败
   - 需要优化激活逻辑，确保激活过程中没有阻塞操作

3. **依赖模块缺失**：
   - 可能的原因：依赖未正确安装、打包配置错误、`.vscodeignore` 排除了必要文件
   - 需要检查打包配置，确保所有依赖都被正确打包

4. **适配器未初始化**：
   - 可能的原因：初始化逻辑缺失、初始化过程中出错、激活顺序问题
   - 需要确保插件激活后正确初始化所有适配器

5. **本地模型检测失败**：
   - 可能的原因：本地模型检测逻辑不完善、模型路径配置错误、依赖缺失
   - 需要增强本地模型检测逻辑，确保本地模型优先使用

6. **优先级逻辑缺失**：
   - 可能的原因：缺少优先级排序逻辑、配置顺序不合理
   - 需要实现明确的模型优先级排序逻辑

7. **配置复杂性**：
   - 可能的原因：默认配置不合理、配置项过多、缺乏默认值
   - 需要优化默认配置，简化用户配置步骤

8. **错误处理不完善**：
   - 可能的原因：错误处理逻辑简单、错误信息不详细、缺乏用户指导
   - 需要增强错误处理，提供更详细的错误信息和处理建议

### 分析结果

1. **命令未找到错误**：
   - 分析：`package.json` 中的 `activationEvents` 配置不完整，缺少部分命令的激活事件
   - 影响：插件无法正确激活，导致命令不可用

2. **插件状态显示 "Not yet activated"**：
   - 分析：`registry.ts` 中的 `loadConfigurations` 方法包含异步操作，阻塞了插件激活
   - 影响：插件无法正常激活，所有功能不可用

3. **依赖模块缺失**：
   - 分析：`.vscodeignore` 文件排除了 `node_modules`，导致依赖模块未被打包
   - 影响：插件激活失败，无法使用任何功能

4. **适配器未初始化**：
   - 分析：插件激活后未初始化适配器，导致适配器状态为未初始化
   - 影响：无法使用 AI 模型进行生成操作

5. **本地模型检测失败**：
   - 分析：适配器未正确检测本地模型状态，默认尝试远程 API
   - 影响：即使有本地模型，仍依赖网络连接

6. **优先级逻辑缺失**：
   - 分析：缺少明确的模型优先级排序逻辑，模型使用顺序不符合预期
   - 影响：可能使用重量级模型，影响性能和响应速度

7. **配置复杂性**：
   - 分析：默认配置未启用最适合本地使用的模型，用户需要手动配置
   - 影响：用户体验差，配置步骤繁琐

8. **错误处理不完善**：
   - 分析：错误处理逻辑简单，错误信息不详细
   - 影响：用户难以理解和解决问题

### 采取的技术手段

1. **命令未找到错误**：
   - 技术手段：修改 `package.json` 中的 `activationEvents`，添加所有命令的激活事件，包括 `onStartupFinished` 作为后备激活事件
   - 效果：插件能够正确激活，所有命令可用

2. **插件状态显示 "Not yet activated"**：
   - 技术手段：移除 `registry.ts` 中可能导致激活失败的异步操作，在插件激活后延迟 1 秒初始化适配器
   - 效果：插件能够正常激活，状态显示为 "Activated"

3. **依赖模块缺失**：
   - 技术手段：从 `.vscodeignore` 中移除 `node_modules` 排除规则，确保所有依赖都被正确打包
   - 效果：插件能够正常激活，所有依赖可用

4. **适配器未初始化**：
   - 技术手段：在 `extension.ts` 中添加适配器初始化逻辑，确保插件激活后初始化所有启用的适配器
   - 效果：适配器能够正确初始化，AI 模型可用

5. **本地模型检测失败**：
   - 技术手段：增强本地模型检测逻辑，确保本地模型优先使用，添加详细的日志输出
   - 效果：优先使用本地模型，减少网络依赖

6. **优先级逻辑缺失**：
   - 技术手段：在 `registry.ts` 中实现模型优先级排序，确保按照 Sketch-RNN > Diffusers > Stable Diffusion WebUI 的顺序使用
   - 效果：优先使用轻量级模型，提高性能和响应速度

7. **配置复杂性**：
   - 技术手段：优化默认配置，启用 Sketch-RNN 作为默认模型，简化用户配置步骤
   - 效果：用户安装后无需复杂配置即可使用

8. **错误处理不完善**：
   - 技术手段：增强错误处理，提供更详细的错误信息和处理建议，添加日志输出
   - 效果：用户能够更好地理解和解决问题

## 更多帮助
- VSCode 扩展文档：https://code.visualstudio.com/api
- 技术架构：[SketchPlugin-Technical-Architecture.md](./SketchPlugin-Technical-Architecture.md)
- 执行计划：[SketchPlugin-Execution-Plan.md](./SketchPlugin-Execution-Plan.md)
