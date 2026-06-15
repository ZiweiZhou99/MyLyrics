import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { parseBuffer } from 'bplist-parser';
import chokidar, { FSWatcher } from 'chokidar';
import { TrackInfo } from './lrc';

interface HistoryTrackRow {
  id: string;
  name: string;
  duration: number;
  artists: Array<{ name: string }>;
  album?: { name: string; picUrl?: string };
}

interface PlayingListItem {
  displayOrder: number;
  isPlayedOnce: boolean;
  track: {
    id: string | number;
    name: string;
    duration: number;
    artists: Array<{ name: string }>;
    album: { name: string; picUrl?: string };
  };
}

interface PlayingListData {
  list: PlayingListItem[];
}

export interface NowPlayingSnapshot {
  track: TrackInfo;
  changedAt: number;
  playStartedAt: number;
}

const CONTAINER_BASE = path.join(
  os.homedir(),
  'Library/Containers/com.netease.163music/Data/Documents/storage'
);

const SQLITE_PATH = path.join(CONTAINER_BASE, 'sqlite_storage.sqlite3');

const PLAYING_LIST_PATH = path.join(
  CONTAINER_BASE,
  'file_storage/webdata/file/playingList'
);

function parseTrackInfo(data: HistoryTrackRow): TrackInfo {
  return {
    id: String(data.id),
    name: data.name,
    artists: data.artists.map((a) => a.name).join(' / '),
    album: data.album?.name ?? '',
    duration: data.duration,
    picUrl: data.album?.picUrl,
  };
}

function readLatestFromHistory(): NowPlayingSnapshot | null {
  try {
    if (!fs.existsSync(SQLITE_PATH)) return null;

    const stdout = execFileSync(
      'sqlite3',
      [
        '-json',
        SQLITE_PATH,
        'SELECT playtime, jsonStr FROM historyTracks ORDER BY playtime DESC LIMIT 1;',
      ],
      { encoding: 'utf8', timeout: 2000 }
    );

    const rows = JSON.parse(stdout) as Array<{ playtime: number; jsonStr: string }>;
    if (!rows.length) return null;

    const row = rows[0];
    const data = JSON.parse(row.jsonStr) as HistoryTrackRow;
    const track = parseTrackInfo(data);

    return {
      track,
      changedAt: row.playtime,
      playStartedAt: row.playtime,
    };
  } catch {
    return null;
  }
}

function readPlayingListFallback(): NowPlayingSnapshot | null {
  try {
    if (!fs.existsSync(PLAYING_LIST_PATH)) return null;

    const buffer = fs.readFileSync(PLAYING_LIST_PATH);
    const parsed = parseBuffer(buffer) as Array<{ $objects?: string[] }>;
    const objects = parsed[0]?.$objects;
    if (!objects || objects.length < 2) return null;

    const data = JSON.parse(objects[1]) as PlayingListData;
    if (!data.list?.length) return null;

    const candidates = [...data.list].sort((a, b) => a.displayOrder - b.displayOrder);
    const current =
      candidates.find((item) => !item.isPlayedOnce) ?? candidates[0];

    const trackData = current.track;
    const stat = fs.statSync(PLAYING_LIST_PATH);

    return {
      track: {
        id: String(trackData.id),
        name: trackData.name,
        artists: trackData.artists.map((a) => a.name).join(' / '),
        album: trackData.album.name,
        duration: trackData.duration,
        picUrl: trackData.album.picUrl,
      },
      changedAt: stat.mtimeMs,
      playStartedAt: stat.mtimeMs,
    };
  } catch {
    return null;
  }
}

export function getNowPlaying(): NowPlayingSnapshot | null {
  return readLatestFromHistory() ?? readPlayingListFallback();
}

export function isNeteaseInstalled(): boolean {
  return fs.existsSync('/Applications/NeteaseMusic.app');
}

export function getPlayingListPath(): string {
  return PLAYING_LIST_PATH;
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
    this.check();

    this.watcher = chokidar.watch([SQLITE_PATH, PLAYING_LIST_PATH], {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 100 },
    });

    this.watcher.on('change', () => this.check());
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
        if (!fs.existsSync(SQLITE_PATH) && !fs.existsSync(PLAYING_LIST_PATH)) {
          this.onError?.('未找到网易云播放数据，请先在网易云音乐中播放一首歌');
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
