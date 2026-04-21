#!/bin/bash

# SketchPlugin 一键部署脚本 (macOS/Linux)
echo "SketchPlugin 部署脚本"
echo "======================================="

echo "1. 检查 Node.js 环境..."
if ! command -v node &> /dev/null; then
    echo "错误: Node.js 未安装或不在 PATH 中"
    exit 1
fi
node --version

echo "2. 检查 npm 环境..."
if ! command -v npm &> /dev/null; then
    echo "错误: npm 未安装"
    exit 1
fi
npm --version

echo "3. 安装依赖..."
npm install
if [ $? -ne 0 ]; then
    echo "错误: 依赖安装失败"
    exit 1
fi

echo "4. 编译项目..."
npm run compile
if [ $? -ne 0 ]; then
    echo "错误: 项目编译失败"
    exit 1
fi

echo "5. 打包插件..."
if ! command -v vsce &> /dev/null; then
    echo "安装 vsce..."
    npm install -g vsce
fi
vsce package
if [ $? -ne 0 ]; then
    echo "错误: 插件打包失败"
    exit 1
fi

echo "6. 部署完成！"
echo "插件已生成在当前目录，文件名为 sketch-plugin-*.vsix"
echo "======================================="
echo "部署成功！"
