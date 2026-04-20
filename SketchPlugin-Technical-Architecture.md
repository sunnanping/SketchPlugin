## 1. Architecture Design
```mermaid
graph TD
    A[VSCode Extension] --> B[UI Layer]
    B --> C[Core Logic Layer]
    C --> D[AI Model Adapter Layer]
    D --> E[External AI Services]
    C --> F[File System]
    C --> G[Clipboard]
    C --> H[Markdown Integration]
    
    subgraph UI Layer
        B1[Sidebar Panel]
        B2[Command Palette]
        B3[Settings UI]
    end
    
    subgraph Core Logic Layer
        C1[Input Processor]
        C2[Sketch Generator]
        C3[Result Manager]
        C4[Operation Handler]
    end
    
    subgraph AI Model Adapter Layer
        D1[Model Registry]
        D2[Adapter Interface]
        D3[Specific Model Adapters]
    end
```

## 2. Technology Description
- Frontend: VSCode Extension API + TypeScript
- Initialization Tool: yo code (VSCode Extension Generator)
- Backend: None (AI models run locally or via API)
- AI Models: MIT-licensed open source models (e.g., Stable Diffusion, ControlNet)
- File System: VSCode FileSystem API
- Clipboard: VSCode Clipboard API
- Markdown Integration: VSCode Markdown API

## 3. Route Definitions
| 命令 | 目的 |
|-------|---------|
| sketch.generate | 生成新的素描 |
| sketch.regenerate | 重新生成素描 |
| sketch.iterate | 基于选中的素描进行迭代 |
| sketch.download | 下载选中的素描 |
| sketch.copy | 复制选中的素描到剪贴板 |
| sketch.insert | 插入素描到当前文件 |
| sketch.settings | 打开插件设置 |

## 4. API Definitions
### 4.1 Core API Interfaces
```typescript
// 输入源类型
type InputSourceType = 'text' | 'url' | 'image' | 'upload';

// 输入源数据
interface InputSource {
  type: InputSourceType;
  content: string; // 文本内容、URL或文件路径
}

// 生成参数
interface GenerationParams {
  gridSize: 4 | 6 | 9;
  style: string;
  iterations: number;
  quality: number;
  speed: number;
}

// 素描结果
interface SketchResult {
  id: string;
  image: Buffer;
  metadata: {
    timestamp: number;
    parameters: GenerationParams;
    input: InputSource;
  };
}

// AI模型适配器接口
interface AIModelAdapter {
  generate: (input: InputSource, params: GenerationParams) => Promise<SketchResult[]>;
  iterate: (baseSketch: SketchResult, params: GenerationParams) => Promise<SketchResult[]>;
  validate: () => boolean;
}
```

### 4.2 VSCode Extension API Usage
- `window.createViewColumn()`: 创建侧边栏视图
- `window.registerTreeDataProvider()`: 提供结果树状视图
- `commands.registerCommand()`: 注册插件命令
- `workspace.getConfiguration()`: 读取和写入配置
- `env.clipboard.writeImage()`: 复制图片到剪贴板
- `workspace.fs.writeFile()`: 保存文件到文件系统

## 5. Server Architecture Diagram
- 不适用，本插件为纯VSCode扩展，无后端服务器

## 6. Data Model
### 6.1 Data Model Definition
```mermaid
erDiagram
    SETTINGS ||--o{ MODEL_CONFIG : contains
    SETTINGS ||--o{ GENERATION_PARAMS : contains
    SKETCH_RESULT ||--o{ METADATA : contains
    METADATA ||--o{ GENERATION_PARAMS : references
    METADATA ||--o{ INPUT_SOURCE : references
```

### 6.2 Data Definition Language
#### Settings Storage
```typescript
// settings.json
interface SketchPluginSettings {
  aiModels: {
    [modelId: string]: {
      name: string;
      path: string;
      type: string;
      license: string;
      enabled: boolean;
    };
  };
  defaultParams: {
    gridSize: 4 | 6 | 9;
    style: string;
    iterations: number;
    quality: number;
    speed: number;
  };
  outputDirectory: string;
  autoSave: boolean;
}
```

#### Sketch Result Storage
```typescript
// 临时存储在内存中，可选持久化到文件系统
interface SketchResultStorage {
  [resultId: string]: SketchResult;
}
```