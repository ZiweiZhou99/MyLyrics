# MyLyrics

macOS / Windows 桌面歌词工具：实时监听网易云音乐正在播放的歌曲，自动拉取歌词并随播放进度滚动高亮。英文歌曲自动展示原文 + 中文翻译（若网易云有翻译歌词）。

## 功能

- 自动检测网易云音乐当前播放歌曲（macOS / Windows）
- LRC 时间轴歌词同步滚动
- 英文歌自动显示中英对照（原文 + 翻译）
- 半透明悬浮窗，始终置顶
- **三种展示模式**（标题栏按钮循环切换）：标准 / 紧凑 / 隐蔽
- 歌词偏移微调（±0.5 秒）；点击歌词行可校准进度

## 环境要求

- **macOS** 或 **Windows 10/11**（已安装 [网易云音乐](https://music.163.com/#/download) 桌面版或 Microsoft Store 版）
- **开发 / 自行构建**：Node.js 18+
- **安装包分发**：对方只需对应系统 + 网易云，无需 Node.js

## 快速开始

### 方式一：安装包（推荐给非开发者）

在项目目录执行打包：

```bash
npm install
npm run pack        # macOS
npm run pack:win    # Windows
npm run pack:all    # 同时打 macOS + Windows
```

**macOS** 产物（`release/`）：

| 文件 | 说明 |
|------|------|
| `NCM Lyrics-1.0.0-arm64.dmg` | Apple 芯片 Mac 安装镜像 |
| `NCM Lyrics-1.0.0-x64.dmg` | Intel Mac 安装镜像 |
| 同名 `.zip` | 解压即用版 |

**Windows** 产物（`release/`）：

| 文件 | 说明 |
|------|------|
| `NCM Lyrics-1.0.0-win-x64.exe` | 64 位安装程序（推荐） |
| `NCM Lyrics-1.0.0-win-x64.zip` | 绿色解压版 |

**Windows 使用步骤：**

1. 运行安装程序或解压 zip，启动 **NCM Lyrics**
2. 打开网易云音乐（桌面版或 Microsoft Store 版均可），**至少播放一首歌**
3. 歌词窗口会自动跟随当前歌曲；暂停/拖动进度条会通过系统媒体控件（SMTC）同步

> Windows 播放检测读取 `%LOCALAPPDATA%\Netease\CloudMusic\` 下的本地播放记录（`history` / `queue` / SQLite）。Microsoft Store 版使用 UWP 本地数据库作为备选。若切歌后未更新，请再切一次歌或重启网易云。

把对应平台的安装包发给对方即可。

**macOS** 安装步骤：

1. 双击 DMG，将 **NCM Lyrics** 拖入「应用程序」
2. **首次打开**：右键应用 → **打开**（未签名应用需此步骤）
3. 在「系统设置 → 隐私与安全性 → 辅助功能」中允许 **NCM Lyrics**
4. 打开网易云并播放歌曲

### 方式二：桌面快捷方式（开发者本地）

```bash
git clone https://github.com/ZiweiZhou99/MyLyrics.git
cd MyLyrics
npm install          # 首次需要
npm run shortcut     # 创建桌面快捷方式
```

完成后双击桌面上的 **NCM Lyrics** 即可启动。若系统提示无法打开，请**右键 → 打开**。

### 方式三：终端启动

```bash
git clone https://github.com/ZiweiZhou99/MyLyrics.git
cd MyLyrics
npm install          # 首次需要
npm start
```

### 方式四：双击 command 文件

在 Finder 中双击项目里的 **`启动 NCM Lyrics.command`**（首次需在右键菜单中允许执行）。

首次使用前，请**打开网易云音乐并播放至少一首歌**（切换一次歌曲），以便客户端生成本地播放列表文件。

## 使用说明

1. 启动本工具
2. 在网易云音乐中正常播放歌曲
3. 歌词窗口会自动显示当前歌曲，并随播放进度滚动

若歌词与播放略有偏差，**点击对应歌词行**即可校准；也可用底部的 **−0.5s / +0.5s** 微调，或点 **重置** 恢复默认。

### 展示模式

点击标题栏 **标 / 紧 / 隐** 按钮循环切换：

| 模式 | 说明 |
|------|------|
| **标准** | 完整界面：封面、滚动歌词、状态栏 |
| **紧凑** | 缩小窗口，保留全部功能 |
| **隐蔽** | 仅显示当前一句歌词，背景完全透明，鼠标悬停才显示控制栏 |

模式选择会自动保存，下次启动时恢复。

## 歌词同步精度

**macOS**：通过网易云界面进度条读取播放位置（需辅助功能权限）。若读取失败，则回退到切歌时间估算。可选安装 [media-control](https://github.com/ungive/media-control) 作为备选。

**Windows**：通过系统媒体控件 SMTC 读取播放/暂停与进度（无需辅助功能权限）。若 SMTC 不可用，则回退到切歌时间估算。

**macOS 首次使用进度同步**，请在「系统设置 → 隐私与安全性 → 辅助功能」中允许 **NCM Lyrics**（安装包）或 **Electron**（`npm start` 开发时），并保持网易云**主窗口打开**（可最小化，不要点关闭）。

## 技术原理

| 模块 | 说明 |
|------|------|
| 播放检测 (macOS) | 读取网易云 SQLite `historyTracks` / `playingList` |
| 播放检测 (Windows) | 读取 `webdata/file/history`、`queue`、桌面 SQLite 或 Store 版 UWP 数据库 |
| 进度同步 (macOS) | JXA 读取界面进度 + 可选 media-control |
| 进度同步 (Windows) | SMTC 系统媒体控件（PowerShell） |
| 歌词来源 | 网易云公开 API `music.163.com/api/song/lyric` |
| 界面 | Electron 无边框透明窗口 |

## 项目结构

```
electron/     主进程
lib/          播放检测、歌词解析、API
renderer/     歌词 UI
```

## 已知限制

- 需使用官方网易云客户端（桌面版或 Microsoft Store 版）
- 部分歌曲可能没有翻译歌词
- Windows 不同版本客户端本地数据路径可能略有差异；若无法检测播放，请先播放一首歌并重启客户端
- macOS 未安装 media-control 时，暂停/拖动进度条后同步可能略有偏差，可用偏移按钮或点击歌词行修正

## License

MIT
