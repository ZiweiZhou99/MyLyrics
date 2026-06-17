import fs from 'fs';
import path from 'path';
import { app } from 'electron';
import { parseBuffer } from 'bplist-parser';
import chokidar, { FSWatcher } from 'chokidar';
import initSqlJs, { SqlJsStatic } from 'sql.js';
import { TrackInfo } from './lrc';
import { trackFromRaw, RawTrackJson } from './netease-track-parse';

interface HistoryEntry {
  track: RawTrackJson;
  time?: number;
  startlogtime?: number;
}

interface PlayingListItem {
  displayOrder: number;
  isPlayedOnce: boolean;
  track: RawTrackJson;
}

interface PlayingListData {
  list: PlayingListItem[];
}

export interface NowPlayingSnapshot {
  track: TrackInfo;
  changedAt: number;
  playStartedAt: number;
}

const CLOUD_MUSIC_BASE = path.join(
  process.env.LOCALAPPDATA ?? '',
  'Netease',
  'CloudMusic'
);

const WEBDATA_FILE_DIR = path.join(CLOUD_MUSIC_BASE, 'webdata', 'file');

const HISTORY_JSON_PATH = path.join(WEBDATA_FILE_DIR, 'history');
const QUEUE_JSON_PATH = path.join(WEBDATA_FILE_DIR, 'queue');
const PLAYING_LIST_PATH = path.join(WEBDATA_FILE_DIR, 'playingList');

const DESKTOP_SQLITE_PATHS = [
  path.join(CLOUD_MUSIC_BASE, 'storage', 'sqlite_storage.sqlite3'),
  path.join(CLOUD_MUSIC_BASE, 'Data', 'storage', 'sqlite_storage.sqlite3'),
  path.join(CLOUD_MUSIC_BASE, 'storage', 'file_storage', 'sqlite_storage.sqlite3'),
];

let sqlModule: SqlJsStatic | null = null;
let sqlInitPromise: Promise<SqlJsStatic> | null = null;

function ensureSql(): Promise<SqlJsStatic> {
  if (sqlModule) return Promise.resolve(sqlModule);
  if (!sqlInitPromise) {
    sqlInitPromise = initSqlJs({
      locateFile: (file: string) => {
        if (app.isPackaged) {
          return path.join(process.resourcesPath, 'sql.js/dist', file);
        }
        return require.resolve(`sql.js/dist/${file}`);
      },
    }).then((sql: SqlJsStatic) => {
      sqlModule = sql;
      return sql;
    });
  }
  return sqlInitPromise;
}

function findUwpSqlitePath(): string | null {
  const packagesDir = path.join(process.env.LOCALAPPDATA ?? '', 'Packages');
  if (!fs.existsSync(packagesDir)) return null;

  for (const entry of fs.readdirSync(packagesDir)) {
    if (!/163|netease|cloudmusic/i.test(entry)) continue;
    const dbPath = path.join(packagesDir, entry, 'LocalState', '_cloudmusic.sqlite');
    if (fs.existsSync(dbPath)) return dbPath;
  }
  return null;
}

function readJsonArrayFromFile(filePath: string): unknown[] | null {
  if (!fs.existsSync(filePath)) return null;

  const buffer = fs.readFileSync(filePath);

  try {
    const text = buffer.toString('utf8').trim();
    if (text.startsWith('[')) {
      const parsed = JSON.parse(text) as unknown[];
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch {
    // fall through to bplist
  }

  try {
    const parsed = parseBuffer(buffer) as Array<{ $objects?: string[] }>;
    const objects = parsed[0]?.$objects;
    if (!objects || objects.length < 2) return null;
    const data = JSON.parse(objects[1]) as unknown[];
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function snapshotFromHistoryEntry(
  entry: HistoryEntry,
  fallbackTime: number
): NowPlayingSnapshot | null {
  if (!entry?.track?.id) return null;
  const changedAt = entry.time ?? entry.startlogtime ?? fallbackTime;
  return {
    track: trackFromRaw(entry.track),
    changedAt,
    playStartedAt: changedAt,
  };
}

function readHistoryJson(): NowPlayingSnapshot | null {
  const entries = readJsonArrayFromFile(HISTORY_JSON_PATH) as HistoryEntry[] | null;
  if (!entries?.length) return null;
  const stat = fs.statSync(HISTORY_JSON_PATH);
  return snapshotFromHistoryEntry(entries[0], stat.mtimeMs);
}

function readQueueJson(): NowPlayingSnapshot | null {
  const entries = readJsonArrayFromFile(QUEUE_JSON_PATH) as HistoryEntry[] | null;
  if (!entries?.length) return null;
  const stat = fs.statSync(QUEUE_JSON_PATH);
  return snapshotFromHistoryEntry(entries[0], stat.mtimeMs);
}

function readPlayingListFile(): NowPlayingSnapshot | null {
  if (!fs.existsSync(PLAYING_LIST_PATH)) return null;

  try {
    const buffer = fs.readFileSync(PLAYING_LIST_PATH);
    let data: PlayingListData | null = null

    try {
      const text = buffer.toString('utf8').trim();
      if (text.startsWith('{')) {
        data = JSON.parse(text) as PlayingListData;
      }
    } catch {
      // try bplist below
    }

    if (!data) {
      const parsed = parseBuffer(buffer) as Array<{ $objects?: string[] }>;
      const objects = parsed[0]?.$objects;
      if (!objects || objects.length < 2) return null;
      data = JSON.parse(objects[1]) as PlayingListData;
    }

    if (!data.list?.length) return null;

    const candidates = [...data.list].sort((a, b) => a.displayOrder - b.displayOrder);
    const current =
      candidates.find((item) => !item.isPlayedOnce) ?? candidates[0];

    const stat = fs.statSync(PLAYING_LIST_PATH);
    return {
      track: trackFromRaw(current.track),
      changedAt: stat.mtimeMs,
      playStartedAt: stat.mtimeMs,
    };
  } catch {
    return null;
  }
}

function readSqliteHistory(sql: SqlJsStatic, dbPath: string): NowPlayingSnapshot | null {
  try {
    const db = new sql.Database(fs.readFileSync(dbPath));
    const result = db.exec(
      'SELECT playtime, jsonStr FROM historyTracks ORDER BY playtime DESC LIMIT 1;'
    );
    db.close();

    if (!result.length || !result[0].values.length) return null;

    const playtime = result[0].values[0][0] as number;
    const jsonStr = result[0].values[0][1] as string;
    const data = JSON.parse(jsonStr) as RawTrackJson;

    return {
      track: trackFromRaw(data),
      changedAt: playtime,
      playStartedAt: playtime,
    };
  } catch {
    return null;
  }
}

function readUwpPlayHistory(sql: SqlJsStatic, dbPath: string): NowPlayingSnapshot | null {
  try {
    const db = new sql.Database(fs.readFileSync(dbPath));
    const result = db.exec(
      'SELECT updatetime, resourcedata FROM playhistory ORDER BY updatetime DESC LIMIT 1;'
    );
    db.close();

    if (!result.length || !result[0].values.length) return null;

    const updatetime = result[0].values[0][0] as number;
    const resourceData = result[0].values[0][1] as string;
    const parsed = JSON.parse(resourceData) as { track?: RawTrackJson };
    if (!parsed.track?.id) return null;

    return {
      track: trackFromRaw(parsed.track),
      changedAt: updatetime,
      playStartedAt: updatetime,
    };
  } catch {
    return null;
  }
}

function readFromSqliteStores(): NowPlayingSnapshot | null {
  if (!sqlModule) return null;

  for (const dbPath of DESKTOP_SQLITE_PATHS) {
    const snapshot = readSqliteHistory(sqlModule, dbPath);
    if (snapshot) return snapshot;
  }

  const uwpPath = findUwpSqlitePath();
  if (uwpPath) {
    return readUwpPlayHistory(sqlModule, uwpPath);
  }

  return null;
}

export function getNowPlaying(): NowPlayingSnapshot | null {
  return (
    readFromSqliteStores() ??
    readHistoryJson() ??
    readQueueJson() ??
    readPlayingListFile()
  );
}

export function isNeteaseInstalled(): boolean {
  if (fs.existsSync(CLOUD_MUSIC_BASE)) return true;

  const programFiles = [
    process.env['ProgramFiles'],
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ].filter(Boolean) as string[];

  for (const base of programFiles) {
    const candidates = [
      path.join(base, 'Netease', 'CloudMusic', 'cloudmusic.exe'),
      path.join(base, 'Netease', 'CloudMusic', 'CloudMusic.exe'),
    ];
    if (candidates.some((p) => fs.existsSync(p))) return true;
  }

  return findUwpSqlitePath() !== null;
}

export function getWatchPaths(): string[] {
  const paths = [
    HISTORY_JSON_PATH,
    QUEUE_JSON_PATH,
    PLAYING_LIST_PATH,
    ...DESKTOP_SQLITE_PATHS,
  ];

  const uwp = findUwpSqlitePath();
  if (uwp) paths.push(uwp);

  return paths.filter((p) => p && fs.existsSync(p));
}

export function getDataMissingMessage(): string {
  return '未找到网易云播放数据。请确认已安装网易云音乐桌面版或 Microsoft Store 版，并至少播放一首歌后再试';
}

export type TrackChangeCallback = (snapshot: NowPlayingSnapshot) => void;

export class NeteaseMonitor {
  private watcher: FSWatcher | null = null;
  private pollTimer: NodeJS.Timeout | null = null;
  private lastTrackId: string | null = null;
  private lastPlayStartedAt = 0;
  private onChange: TrackChangeCallback;
  private onError?: (message: string) => void;

  constructor(onChange: TrackChangeCallback, onError?: (message: string) => void) {
    this.onChange = onChange;
    this.onError = onError;
  }

  start(): void {
    void ensureSql().catch(() => {
      // JSON fallbacks still work without sql.js
    });

    this.check();

    const watchTargets = [
      WEBDATA_FILE_DIR,
      path.join(CLOUD_MUSIC_BASE, 'storage'),
      ...getWatchPaths(),
    ];

    this.watcher = chokidar.watch(watchTargets, {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 100 },
    });

    this.watcher.on('change', () => this.check());
    this.watcher.on('add', () => this.check());
    this.watcher.on('error', (err: unknown) => this.onError?.(String(err)));

    this.pollTimer = setInterval(() => this.check(), 800);
  }

  stop(): void {
    this.watcher?.close();
    this.watcher = null;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private check(): void {
    try {
      const snapshot = getNowPlaying();
      if (!snapshot) {
        if (!isNeteaseInstalled()) {
          this.onError?.(getDataMissingMessage());
        } else if (getWatchPaths().length === 0) {
          this.onError?.('请在网易云音乐中播放至少一首歌，以便生成本地播放记录');
        }
        return;
      }

      const trackChanged = snapshot.track.id !== this.lastTrackId;
      const replayed = snapshot.playStartedAt !== this.lastPlayStartedAt;

      if (trackChanged || replayed) {
        this.lastTrackId = snapshot.track.id;
        this.lastPlayStartedAt = snapshot.playStartedAt;
        this.onChange(snapshot);
      }
    } catch (err) {
      this.onError?.(String(err));
    }
  }
}
