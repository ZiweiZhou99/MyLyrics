import type { NowPlayingSnapshot, TrackChangeCallback } from './netease-monitor-darwin';

export type { NowPlayingSnapshot, TrackChangeCallback };

const impl =
  process.platform === 'win32'
    ? require('./netease-monitor-win32')
    : require('./netease-monitor-darwin');

export const getNowPlaying: () => NowPlayingSnapshot | null = impl.getNowPlaying;
export const isNeteaseInstalled: () => boolean = impl.isNeteaseInstalled;
export const getWatchPaths: () => string[] = impl.getWatchPaths;
export const getDataMissingMessage: () => string = impl.getDataMissingMessage;
export const NeteaseMonitor: new (
  onChange: TrackChangeCallback,
  onError?: (message: string) => void
) => {
  start(): void;
  stop(): void;
} = impl.NeteaseMonitor;
