#!/bin/bash
# 创建 macOS 桌面快捷方式（NCM Lyrics.app）

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
APP_NAME="NCM Lyrics.app"
APP_PATH="$PROJECT_DIR/$APP_NAME"
DESKTOP_LINK="$HOME/Desktop/$APP_NAME"

mkdir -p "$APP_PATH/Contents/MacOS"
mkdir -p "$APP_PATH/Contents/Resources"

cat > "$APP_PATH/Contents/Info.plist" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>launcher</string>
  <key>CFBundleIdentifier</key>
  <string>com.local.ncm-lyrics</string>
  <key>CFBundleName</key>
  <string>NCM Lyrics</string>
  <key>CFBundleDisplayName</key>
  <string>NCM Lyrics</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
</dict>
</plist>
EOF

cat > "$APP_PATH/Contents/MacOS/launcher" << 'LAUNCHER'
#!/bin/bash
APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PROJECT_DIR="$(dirname "$APP_DIR")"
exec "$PROJECT_DIR/scripts/launcher.sh"
LAUNCHER

chmod +x "$APP_PATH/Contents/MacOS/launcher"
chmod +x "$PROJECT_DIR/scripts/launcher.sh"

# 桌面快捷方式（符号链接）
rm -f "$DESKTOP_LINK"
ln -sf "$APP_PATH" "$DESKTOP_LINK"

echo "✓ 已创建应用：$APP_PATH"
echo "✓ 已创建桌面快捷方式：$DESKTOP_LINK"
echo ""
echo "双击桌面上的「NCM Lyrics」即可启动。"
echo "若首次打开被系统拦截，请右键 → 打开。"
