import { app, BrowserWindow, ipcMain, screen, systemPreferences } from 'electron';
import path from 'path';
import { fetchLyrics, fetchComments } from '../lib/netease-api';
import { DISPLAY_MODE_BOUNDS, DisplayMode } from '../lib/display-mode';
import { LyricLine, LyricState, SongComment } from '../lib/lrc';
import { NeteaseMonitor, getNowPlaying, isNeteaseInstalled } from '../lib/netease-monitor';
import { setAccessibilityAppName } from '../lib/netease-progress';
import { PositionTracker } from '../lib/position-tracker';

let mainWindow: BrowserWindow | null = null;
let monitor: InstanceType<typeof NeteaseMonitor> | null = null;
let positionTracker: PositionTracker | null = null;

let currentLines: LyricLine[] = [];
let currentComments: SongComment[] = [];
let currentTrackId: string | null = null;
let hasTranslation = false;
let lyricsLoading = false;
let lyricsLoaded = false;
let commentsLoaded = false;
let lyricsLoadSeq = 0;
let currentSyncSource: LyricState['syncSource'] = 'estimated';

function applyWindowMode(mode: DisplayMode): void {
  if (!mainWindow) return;
  const bounds = DISPLAY_MODE_BOUNDS[mode];
  mainWindow.setMinimumSize(bounds.minWidth, bounds.minHeight);
  mainWindow.setSize(bounds.width, bounds.height, true);

  if (process.platform === 'darwin') {
    if (mode === 'stealth') {
      mainWindow.setVibrancy(null);
    } else {
      mainWindow.setVibrancy('under-window');
    }
  }
  mainWindow.setBackgroundColor('#00000000');
}

function createWindow(): void {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: 480,
    height: 560,
    x: Math.round((width - 480) / 2),
    y: Math.round((height - 560) / 2),
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    minWidth: 360,
    minHeight: 400,
    vibrancy: 'under-window',
    visualEffectState: 'active',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  const rendererPath = path.join(__dirname, '../../renderer/index.html');
  mainWindow.loadFile(rendererPath);
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  mainWindow.webContents.on('did-finish-load', () => {
    const snapshot = getNowPlaying();
    if (snapshot) {
      void loadLyricsForTrack(snapshot.track.id);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function sendLyricState(position: number, isPlaying: boolean): void {
  if (!mainWindow) return;

  const snapshot = getNowPlaying();
  const state: LyricState = {
    track: snapshot?.track ?? null,
    lines: currentLines,
    position,
    isPlaying,
    hasTranslation,
    lyricsLoaded,
    comments: currentComments,
    commentsLoaded,
    syncSource: currentSyncSource,
  };
  mainWindow.webContents.send('lyrics:update', state);
}

async function loadLyricsForTrack(trackId: string): Promise<void> {
  const loadSeq = ++lyricsLoadSeq;
  lyricsLoading = true;
  currentTrackId = trackId;
  lyricsLoaded = false;
  commentsLoaded = false;
  currentComments = [];
  sendLyricState(0, true);

  try {
    const [lyricResult, comments] = await Promise.all([
      fetchLyrics(trackId),
      fetchComments(trackId).catch(() => [] as SongComment[]),
    ]);
    if (loadSeq !== lyricsLoadSeq) return;

    currentLines = lyricResult.lines;
    hasTranslation = lyricResult.hasTranslation;
    currentComments = comments;
    lyricsLoaded = true;
    commentsLoaded = true;
    sendLyricState(0, true);
  } catch (err) {
    if (loadSeq !== lyricsLoadSeq) return;

    currentLines = [];
    currentComments = [];
    hasTranslation = false;
    lyricsLoaded = true;
    commentsLoaded = true;
    mainWindow?.webContents.send('lyrics:error', `获取歌词失败: ${String(err)}`);
    sendLyricState(0, true);
  } finally {
    if (loadSeq === lyricsLoadSeq) {
      lyricsLoading = false;
    }
  }
}

function startMonitoring(): void {
  monitor?.stop();
  positionTracker?.stop();

  monitor = new NeteaseMonitor(
    (snapshot) => {
      void loadLyricsForTrack(snapshot.track.id);
      positionTracker?.onTrackChange(snapshot);
    },
    (message) => {
      mainWindow?.webContents.send('lyrics:error', message);
    }
  );

  positionTracker = new PositionTracker(
    ({ position, isPlaying, source }) => {
      currentSyncSource = source;
      sendLyricState(position, isPlaying);
    },
    (message) => {
      mainWindow?.webContents.send('lyrics:hint', message);
    }
  );

  monitor.start();
  void positionTracker.start();

  const snapshot = getNowPlaying();
  if (snapshot) {
    void loadLyricsForTrack(snapshot.track.id);
    positionTracker.onTrackChange(snapshot);
  }
}

app.whenReady().then(() => {
  app.setName('NCM Lyrics');
  setAccessibilityAppName(app.getName());

  if (process.platform === 'darwin') {
    const trusted = systemPreferences.isTrustedAccessibilityClient(false);
    if (!trusted) {
      systemPreferences.isTrustedAccessibilityClient(true);
      setTimeout(() => {
        mainWindow?.webContents.send(
          'lyrics:hint',
          '请允许「NCM Lyrics」或「Electron」辅助功能权限，以同步暂停和拖动进度'
        );
      }, 800);
    }
  }

  if (!isNeteaseInstalled()) {
    const hint =
      process.platform === 'win32'
        ? '未检测到网易云音乐，请确认已安装桌面版或 Microsoft Store 版'
        : '未检测到 NeteaseMusic.app，部分功能可能不可用';
    console.warn(hint);
  }

  createWindow();
  startMonitoring();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      startMonitoring();
    }
  });
});

app.on('window-all-closed', () => {
  monitor?.stop();
  positionTracker?.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.on('window:invalidate', () => {
  mainWindow?.webContents.invalidate();
});

ipcMain.on('window:close', () => mainWindow?.close());
ipcMain.on('window:minimize', () => mainWindow?.minimize());

ipcMain.on('window:set-display-mode', (_event, mode: DisplayMode) => {
  if (mode in DISPLAY_MODE_BOUNDS) {
    applyWindowMode(mode);
  }
});

ipcMain.handle('lyrics:get-state', () => {
  const snapshot = getNowPlaying();
  return {
    track: snapshot?.track ?? null,
    lines: currentLines,
    position: 0,
    isPlaying: true,
    hasTranslation,
    lyricsLoaded,
    comments: currentComments,
    commentsLoaded,
    syncSource: currentSyncSource,
  } satisfies LyricState;
});

ipcMain.on('lyrics:set-offset', (_event, seconds: number) => {
  positionTracker?.setOffset(seconds);
});

ipcMain.handle('lyrics:sync-to-line', (_event, lineTime: number) => {
  return positionTracker?.syncToLineTime(lineTime) ?? 0;
});

ipcMain.on('lyrics:refresh', () => {
  const snapshot = getNowPlaying();
  if (snapshot) {
    void loadLyricsForTrack(snapshot.track.id);
    positionTracker?.onTrackChange(snapshot);
  }
});
