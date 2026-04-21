@echo off

REM SketchPlugin 一键部署脚本 (Windows)
echo SketchPlugin 部署脚本
 echo =======================================

echo 1. 检查 Node.js 环境...
node --version
if %errorlevel% neq 0 (
    echo 错误: Node.js 未安装或不在 PATH 中
    pause
    exit /b 1
)

echo 2. 检查 npm 环境...
npm --version
if %errorlevel% neq 0 (
    echo 错误: npm 未安装
    pause
    exit /b 1
)

echo 3. 安装依赖...
npm install
if %errorlevel% neq 0 (
    echo 错误: 依赖安装失败
    pause
    exit /b 1
)

echo 4. 编译项目...
npm run compile
if %errorlevel% neq 0 (
    echo 错误: 项目编译失败
    pause
    exit /b 1
)

echo 5. 打包插件...
call vsce package
if %errorlevel% neq 0 (
    echo 错误: 插件打包失败
    pause
    exit /b 1
)

echo 6. 部署完成！
echo 插件已生成在当前目录，文件名为 sketch-plugin-*.vsix
echo =======================================
echo 部署成功！
pause
