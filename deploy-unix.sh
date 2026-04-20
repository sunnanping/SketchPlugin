#!/bin/bash

echo "========================================"
echo "  Sketch Plugin - 一键部署脚本 (macOS/Linux)"
echo "========================================"
echo ""

# 检查Python
echo "[1/5] 检查Python环境..."
if ! command -v python3 &> /dev/null; then
    echo "错误: 未检测到Python3，请先安装Python 3.10+"
    exit 1
fi
PYTHON_VER=$(python3 --version | awk '{print $2}')
echo "Python版本: $PYTHON_VER"
echo ""

# 检查Git
echo "[2/5] 检查Git环境..."
if ! command -v git &> /dev/null; then
    echo "警告: 未检测到Git，将无法自动下载SD WebUI"
    echo "如需自动下载，请先安装Git"
    SKIP_GIT=1
fi

# 创建目录
DEPLOY_DIR="$(dirname "$0")/stable-diffusion-webui"
if [ ! -d "$DEPLOY_DIR" ]; then
    if [ -z "$SKIP_GIT" ]; then
        echo "[3/5] 下载 Stable Diffusion WebUI..."
        git clone https://github.com/AUTOMATIC1111/stable-diffusion-webui.git "$DEPLOY_DIR"
        if [ $? -ne 0 ]; then
            echo "错误: 下载失败"
            exit 1
        fi
    else
        echo "[3/5] 请手动下载 Stable Diffusion WebUI 到: $DEPLOY_DIR"
        echo "或者从已有安装复制过来"
        read -p "按回车继续..."
    fi
else
    echo "[3/5] 目录已存在: $DEPLOY_DIR"
fi

# 创建模型目录
mkdir -p "$DEPLOY_DIR/models/Stable-diffusion"

# 检查模型文件
echo ""
echo "[4/5] 检查模型文件..."
MODEL_FOUND=0
for f in "$DEPLOY_DIR/models/Stable-diffusion"/*.safetensors "$DEPLOY_DIR/models/Stable-diffusion"/*.ckpt; do
    if [ -f "$f" ]; then
        MODEL_FOUND=1
        echo "发现模型: $(basename "$f")"
    fi
done

if [ $MODEL_FOUND -eq 0 ]; then
    echo "警告: 未发现模型文件"
    echo ""
    echo "请下载素描专用模型到: $DEPLOY_DIR/models/Stable-diffusion"
    echo "推荐模型:"
    echo "  - Sketch-Specific Models (Hugging Face)"
    echo "  - Any Stable Diffusion 1.5 model"
    echo ""
fi

# 创建启动脚本
echo "[5/5] 创建启动快捷方式..."
cat > "$(dirname "$0")/start-sd-webui.sh" << EOF
#!/bin/bash
cd "$DEPLOY_DIR"
echo "启动 Stable Diffusion WebUI..."
echo "启动后请在 Sketch Plugin 中设置 Endpoint 为: http://127.0.0.1:7860"
echo ""
bash webui.sh --api
EOF
chmod +x "$(dirname "$0")/start-sd-webui.sh"

echo ""
echo "========================================"
echo "部署完成！"
echo ""
echo "下一步:"
echo "1. 如果还没有模型，请先下载素描模型"
echo "2. 运行 ./start-sd-webui.sh 启动 SD WebUI"
echo "3. 在 VS Code Sketch Plugin 设置中启用 Stable Diffusion WebUI"
echo "4. 设置 Endpoint 为: http://127.0.0.1:7860"
echo ""
echo "提示: 也可以使用已有的 SD WebUI 安装，只需设置正确的 Endpoint"
echo "========================================"
echo ""
