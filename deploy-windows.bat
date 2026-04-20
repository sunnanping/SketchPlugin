@echo off
chcp 65001 >nul
echo ========================================
echo   Sketch Plugin - 一键部署脚本 (Windows)
echo ========================================
echo.

REM 检查Python
echo [1/5] 检查Python环境...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 错误: 未检测到Python，请先安装Python 3.10+
    echo 下载地址: https://www.python.org/downloads/
    pause
    exit /b 1
)
for /f "tokens=2" %%i in ('python --version 2^>^&1') do set PYTHON_VER=%%i
echo Python版本: %PYTHON_VER%
echo.

REM 检查Git
echo [2/5] 检查Git环境...
git --version >nul 2>&1
if %errorlevel% neq 0 (
    echo 警告: 未检测到Git，将无法自动下载SD WebUI
    echo 如需自动下载，请先安装Git: https://git-scm.com/downloads
    echo.
    set SKIP_GIT=1
)

REM 创建目录
set DEPLOY_DIR=%~dp0stable-diffusion-webui
if not exist "%DEPLOY_DIR%" (
    if "%SKIP_GIT%" neq "1" (
        echo [3/5] 下载 Stable Diffusion WebUI...
        git clone https://github.com/AUTOMATIC1111/stable-diffusion-webui.git "%DEPLOY_DIR%"
        if %errorlevel% neq 0 (
            echo 错误: 下载失败
            pause
            exit /b 1
        )
    ) else (
        echo [3/5] 请手动下载 Stable Diffusion WebUI 到: %DEPLOY_DIR%
        echo 或者从已有安装复制过来
        pause
    )
) else (
    echo [3/5] 目录已存在: %DEPLOY_DIR%
)

REM 创建模型目录
if not exist "%DEPLOY_DIR%\models\Stable-diffusion" mkdir "%DEPLOY_DIR%\models\Stable-diffusion"

REM 检查模型文件
echo.
echo [4/5] 检查模型文件...
set MODEL_FOUND=0
for %%f in ("%DEPLOY_DIR%\models\Stable-diffusion\*.safetensors" "%DEPLOY_DIR%\models\Stable-diffusion\*.ckpt") do (
    if exist "%%f" (
        set MODEL_FOUND=1
        echo 发现模型: %%~nxf
    )
)

if %MODEL_FOUND% equ 0 (
    echo 警告: 未发现模型文件
    echo.
    echo 请下载素描专用模型到: %DEPLOY_DIR%\models\Stable-diffusion
    echo 推荐模型:
    echo   - Sketch-Specific Models (Hugging Face)
    echo   - Any Stable Diffusion 1.5 model
    echo.
)

REM 创建启动脚本
echo [5/5] 创建启动快捷方式...
(
    echo @echo off
    echo cd /d "%DEPLOY_DIR%"
    echo echo 启动 Stable Diffusion WebUI...
    echo echo 启动后请在 Sketch Plugin 中设置 Endpoint 为: http://127.0.0.1:7860
    echo echo.
    echo webui.bat --api
) > "%~dp0start-sd-webui.bat"

echo.
echo ========================================
echo 部署完成！
echo.
echo 下一步:
echo 1. 如果还没有模型，请先下载素描模型
echo 2. 运行 start-sd-webui.bat 启动 SD WebUI
echo 3. 在 VS Code Sketch Plugin 设置中启用 Stable Diffusion WebUI
echo 4. 设置 Endpoint 为: http://127.0.0.1:7860
echo.
echo 提示: 也可以使用已有的 SD WebUI 安装，只需设置正确的 Endpoint
echo ========================================
echo.
pause
