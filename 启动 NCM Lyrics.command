#!/bin/bash
# 双击此文件启动（会打开终端窗口）

cd "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

echo "正在启动 NCM Lyrics…"
npm start

echo ""
echo "按回车键关闭窗口…"
read -r
