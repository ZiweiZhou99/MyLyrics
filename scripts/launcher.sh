#!/bin/bash
# NCM Lyrics 启动脚本（由 .app 快捷方式调用）

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR" || exit 1

export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  osascript -e 'display alert "NCM Lyrics 启动失败" message "未找到 Node.js，请先安装：https://nodejs.org" as critical'
  exit 1
fi

if [ ! -d "node_modules" ]; then
  osascript -e 'display notification "首次启动，正在安装依赖…" with title "NCM Lyrics"'
  npm install || {
    osascript -e 'display alert "NCM Lyrics 启动失败" message "依赖安装失败，请在终端进入项目目录执行 npm install" as critical'
    exit 1
  }
fi

npm run build --silent 2>/dev/null || npm run build || exit 1
exec "$PROJECT_DIR/node_modules/.bin/electron" "$PROJECT_DIR"
