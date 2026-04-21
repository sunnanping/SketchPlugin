# Sketch-RNN 本地包优先实现计划

## 任务目标
将 Sketch-RNN 的使用优先级调整为：
1. **优先使用本地包和预训练模型**
2. **本地包不可用或报错时，降级使用 HTTP API**

## 实现步骤

### 1. 调研 magenta/sketch-rnn 包和预训练模型
- 研究 @magenta/sketch-rnn npm 包的可用性
- 查找 Sketch-RNN 预训练模型的官方下载地址
- 确定模型文件格式和存储目录结构

### 2. 创建模型存储目录
- 在 `SketchPlugin/models/sketch-rnn/` 目录下创建模型存储结构
- 规划需要下载的预训练模型列表

### 3. 修改 SketchRNNAdapter 实现优先级逻辑
- 更新 `src/ai/sketchRnnAdapter.ts`：
  - 优先加载本地 @magenta/sketch-rnn 包
  - 加载预训练模型（从 models/sketch-rnn/ 目录）
  - 实现本地包不可用时的降级（fallback）机制
  - 添加错误处理和日志记录

### 4. 添加模型下载功能
- 在 modelDownloader.ts 中添加 Sketch-RNN 预训练模型下载功能
- 支持断点续传和进度显示

### 5. 编写单元测试
- 测试本地包加载逻辑
- 测试降级机制
- 测试模型加载功能

### 6. 构建、编译、发布程序
- 使用 npm 编译项目
- 使用 vsce 打包 VSIX 包
- 验证插件功能正常

## 技术细节

### Sketch-RNN 模型下载源
- 官方模型: https://github.com/magenta/sketch-rnn
- 预训练模型: https://storage.googleapis.com/quickdraw-models/sketchRNN/large/

### 目录结构
```
SketchPlugin/
├── models/
│   └── sketch-rnn/
│       ├── bird.zip
│       ├── cat.zip
│       ├── dog.zip
│       └── ... (其他模型)
```

### 优先级实现伪代码
```
function generate(input, params):
    1. 尝试加载本地 magenta/sketch-rnn 包
    2. 如果本地包可用:
       a. 加载预训练模型
       b. 使用本地模型生成草图
    3. 如果本地包不可用或报错:
       a. 记录警告日志
       b. 降级使用 HTTP API
    4. 返回生成结果
```

## 注意事项
- 需要处理本地包和预训练模型缺失的情况
- 确保降级机制的稳定性和错误提示
- 模型文件可能较大，需要处理下载失败的情况
