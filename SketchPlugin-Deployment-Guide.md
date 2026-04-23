# SketchPlugin AI 模型本地部署指南

## 目录
1. [系统要求](#系统要求)
2. [部署方案对比](#部署方案对比)
3. [方案一：Stable Diffusion WebUI（推荐）](#方案一stable-diffusion-webui推荐)
4. [方案二：Diffusers（轻量级）](#方案二diffusers轻量级)
5. [方案三：Sketch-RNN（最简）](#方案三sketch-rnn最简)
6. [一键部署脚本](#一键部署脚本)
7. [验证部署](#验证部署)
8. [模型管理](#模型管理)

---
```
/plan 为了简化本地配置和尽可能安装就能使用的目标，在程序中都要增加本地的末默认配置参数来简化配置、增加在SketchPlugin-Deployment-Guide.md中的配置本地以及远程的配置指南。AI组件按照如下优先级从高到低来使用AI能力，同一组件则是按照先本地调用后远程http-API调用优先级来设计：
-Sketch-RNN
-Diffusers
-Stable Diffusion WebUI
```
## 系统要求

### 最低配置
- **操作系统**：Windows 10+, macOS 10.15+, Linux (Ubuntu 18.04+)
- **CPU**：双核处理器
- **内存**：8 GB RAM
- **硬盘**：10 GB 可用空间
- **GPU**：可选（推荐 NVIDIA 显卡）

### 推荐配置
- **操作系统**：Windows 11, macOS 12+, Linux (Ubuntu 20.04+)
- **CPU**：四核或更高
- **内存**：16 GB+ RAM
- **硬盘**：20 GB+ 可用空间（SSD 更佳）
- **GPU**：NVIDIA 显卡，4 GB+ VRAM（CUDA 支持）

---

## 部署方案对比

| 方案 | 部署难度 | 运行性能 | 功能完整性 | 磁盘占用 | 推荐场景 |
|------|----------|----------|------------|----------|----------|
| Stable Diffusion WebUI | 中等 | 高（GPU） | 完整 | 10-15 GB | 追求高质量、完整功能 |
| Diffusers | 简单 | 中等 | 良好 | 5-8 GB | 平衡性能与易用性 |
| Sketch-RNN | 最简单 | 快（CPU） | 基础 | 500 MB-1 GB | 快速生成、轻量使用 |

---

## 方案一：Stable Diffusion WebUI（推荐）

### Windows 部署步骤

#### 1. 安装 Python
- 下载 Python 3.10.x：https://www.python.org/downloads/
- 安装时勾选「Add Python to PATH」
- 验证安装：打开命令行，输入 `python --version`

#### 2. 安装 Git
- 下载 Git：https://git-scm.com/downloads
- 安装并验证：`git --version`

#### 3. 下载 Stable Diffusion WebUI
```bash
git clone https://github.com/AUTOMATIC1111/stable-diffusion-webui.git
cd stable-diffusion-webui
```

#### 4. 下载素描模型
推荐模型（均为 MIT 许可）：
- Sketch-Specific Model: https://huggingface.co/...
- Pencil Sketch Model: https://huggingface.co/...

将模型文件（`.safetensors` 或 `.ckpt`）放入 `models/Stable-diffusion/` 目录

#### 5. 启动 WebUI
- Windows：双击 `webui.bat`
- 首次启动会自动下载依赖（需要网络）
- 启动完成后，浏览器会自动打开 http://localhost:7860

#### 6. 配置插件
- 在 SketchPlugin 设置中启用「Stable Diffusion WebUI」
- 设置端点：`http://localhost:7860`
- 验证连接

### macOS/Linux 部署步骤
类似 Windows，使用 `webui.sh` 替代 `webui.bat`

---

## 方案二：Diffusers（轻量级）

### 安装步骤

#### 1. 安装 Python
确保 Python 3.8+ 已安装

#### 2. 安装 Diffusers
```bash
pip install diffusers transformers accelerate torch
```

#### 3. 下载模型
```python
from diffusers import StableDiffusionPipeline

pipeline = StableDiffusionPipeline.from_pretrained(
    "runwayml/stable-diffusion-v1-5",
    use_safetensors=True
)
pipeline.save_pretrained("./models/diffusers-stable-diffusion")
```

#### 4. 配置插件
- 在 SketchPlugin 设置中启用「Diffusers (Local)」
- 设置模型路径：指向保存的模型目录

---

## 方案三：Sketch-RNN（最简）

### 安装步骤

#### 1. 安装 Node.js（如未安装）
- 下载：https://nodejs.org/
- 验证：`node --version`

#### 2. 安装 Sketch-RNN
```bash
npm install @magenta/sketch-rnn
```

#### 3. 下载预训练模型
从 Magenta 官方下载 Sketch-RNN 预训练模型
放入 `models/sketch-rnn/` 目录

#### 4. 配置插件
- 在 SketchPlugin 设置中启用「Sketch-RNN」
- 设置模型路径

---

## 一键部署脚本

### Windows 一键部署
创建 `deploy-windows.bat`：
```batch
@echo off
echo ========================================
echo SketchPlugin AI 模型一键部署
echo ========================================

echo [1/5] 检查环境...
python --version >nul 2>&1
if errorlevel 1 (
    echo 错误：未检测到 Python，请先安装 Python 3.10+
    pause
    exit /b 1
)
git --version >nul 2>&1
if errorlevel 1 (
    echo 错误：未检测到 Git，请先安装 Git
    pause
    exit /b 1
)

echo [2/5] 下载 Stable Diffusion WebUI...
git clone https://github.com/AUTOMATIC1111/stable-diffusion-webui.git
cd stable-diffusion-webui

echo [3/5] 创建模型目录...
if not exist "models\Stable-diffusion" mkdir models\Stable-diffusion

echo [4/5] 下载素描模型（需要手动操作）...
echo 请访问以下链接下载模型文件：
echo - https://huggingface.co/...
echo 将模型放入：%cd%\models\Stable-diffusion\
echo.
pause

echo [5/5] 启动 WebUI 首次初始化...
start webui.bat

echo ========================================
echo 部署完成！
echo WebUI 启动后，请在 SketchPlugin 中配置端点：http://localhost:7860
echo ========================================
pause
```

### macOS/Linux 一键部署
创建 `deploy-unix.sh`：
```bash
#!/bin/bash

echo "========================================"
echo "SketchPlugin AI 模型一键部署"
echo "========================================"

echo "[1/5] 检查环境..."
if ! command -v python3 &> /dev/null; then
    echo "错误：未检测到 Python3，请先安装 Python 3.10+"
    exit 1
fi
if ! command -v git &> /dev/null; then
    echo "错误：未检测到 Git，请先安装 Git"
    exit 1
fi

echo "[2/5] 下载 Stable Diffusion WebUI..."
git clone https://github.com/AUTOMATIC1111/stable-diffusion-webui.git
cd stable-diffusion-webui

echo "[3/5] 创建模型目录..."
mkdir -p models/Stable-diffusion

echo "[4/5] 下载素描模型（需要手动操作）..."
echo "请访问以下链接下载模型文件："
echo "- https://huggingface.co/..."
echo "将模型放入：$(pwd)/models/Stable-diffusion/"
echo ""
read -p "按回车继续..."

echo "[5/5] 启动 WebUI 首次初始化..."
chmod +x webui.sh
./webui.sh &

echo "========================================"
echo "部署完成！"
echo "WebUI 启动后，请在 SketchPlugin 中配置端点：http://localhost:7860"
echo "========================================"
```

---

## 验证部署

### 1. 检查 WebUI 运行
- 访问 http://localhost:7860
- 确认页面正常加载

### 2. 测试插件连接
- 打开 VSCode SketchPlugin 面板
- 进入设置
- 点击「测试连接」按钮
- 显示「连接成功」即表示部署正确

### 3. 测试生成
- 输入简单文本，如「一只猫」
- 点击生成
- 确认能正常生成素描

---

## 模型管理

### 切换模型
1. 打开 SketchPlugin 设置
2. 在「AI 模型配置」中选择不同的模型
3. 保存设置后立即生效

### 添加新模型
1. 下载兼容的模型文件（MIT 许可）
2. 放入对应模型目录
3. 在设置中添加新模型配置
4. 启用即可使用

### 删除模型
1. 在设置中禁用模型
2. 可选：从磁盘删除模型文件

---

## 性能优化

### GPU 加速（NVIDIA）
- 安装 CUDA Toolkit
- 安装 PyTorch with CUDA 支持
- WebUI 会自动使用 GPU

### 内存优化
- 使用更小的模型
- 降低生成分辨率
- 关闭不必要的功能

### 离线使用
- 首次部署完成后，所有功能都可离线使用
- 无需网络连接即可生成素描

---

## 更多帮助
- 故障排查：[SketchPlugin-Troubleshooting.md](./SketchPlugin-Troubleshooting.md)
- 用户指南：[SketchPlugin-User-Guide.md](./SketchPlugin-User-Guide.md)
