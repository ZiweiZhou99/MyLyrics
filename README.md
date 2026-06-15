# MyLyrics

macOS 桌面歌词工具：实时监听网易云音乐正在播放的歌曲，自动拉取歌词并随播放进度滚动高亮。英文歌曲自动展示原文 + 中文翻译（若网易云有翻译歌词）。

## 功能

- 自动检测网易云音乐当前播放歌曲
- LRC 时间轴歌词同步滚动
- 英文歌自动显示中英对照（原文 + 翻译）
- 半透明悬浮窗，始终置顶
- **三种展示模式**（标题栏按钮循环切换）：标准 / 紧凑 / 隐蔽
- 歌词偏移微调（±0.5 秒）

## 环境要求

- macOS（已安装 [网易云音乐](https://music.163.com/#/download)）
- Node.js 18+

## 快速开始

### 方式一：桌面快捷方式（推荐）

```bash
git clone https://github.com/ZiweiZhou99/MyLyrics.git
cd MyLyrics
npm install          # 首次需要
npm run shortcut     # 创建桌面快捷方式
```

完成后双击桌面上的 **NCM Lyrics** 即可启动。若系统提示无法打开，请**右键 → 打开**。

### 方式二：终端启动

```bash
git clone https://github.com/ZiweiZhou99/MyLyrics.git
cd MyLyrics
npm install          # 首次需要
npm start
```

### 方式三：双击 command 文件

在 Finder 中双击项目里的 **`启动 NCM Lyrics.command`**（首次需在右键菜单中允许执行）。

首次使用前，请**打开网易云音乐并播放至少一首歌**（切换一次歌曲），以便客户端生成本地播放列表文件。

## 使用说明

1. 启动本工具
2. 在网易云音乐中正常播放歌曲
3. 歌词窗口会自动显示当前歌曲，并随播放进度滚动

若歌词与播放略有偏差，可使用窗口底部的 **−0.5s / +0.5s** 按钮微调。

### 展示模式

点击标题栏 **标 / 紧 / 隐** 按钮循环切换：

| 模式 | 说明 |
|------|------|
| **标准** | 完整界面：封面、滚动歌词、状态栏 |
| **紧凑** | 缩小窗口，保留全部功能 |
| **隐蔽** | 仅显示当前一句歌词，背景完全透明，鼠标悬停才显示控制栏 |

模式选择会自动保存，下次启动时恢复。

## 歌词同步精度

默认通过「切歌时间 + 本地计时」估算播放进度，大多数场景下足够流畅。

若已安装 [media-control](https://github.com/ungive/media-control)（`brew install media-control`），工具会优先读取系统「正在播放」的精确进度，同步更准确（含暂停/继续）。

## 技术原理

| 模块 | 说明 |
|------|------|
| 播放检测 | 读取网易云 SQLite `historyTracks` 最新记录（切歌即时更新） |
| 歌词来源 | 网易云公开 API `music.163.com/api/song/lyric` |
| 界面 | Electron 无边框透明窗口 |

## 项目结构

```
electron/     主进程
lib/          播放检测、歌词解析、API
renderer/     歌词 UI
```

## 已知限制

- 仅支持 macOS 版网易云音乐
- 部分歌曲可能没有翻译歌词
- 未安装 media-control 时，暂停/拖动进度条后同步可能略有偏差，可用偏移按钮修正

## License

MIT
