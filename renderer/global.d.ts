import { LyricState } from '../lib/lrc';

declare global {
  interface Window {
    DanmakuPlayer: new (layerEl: HTMLElement) => {
      setEnabled: (enabled: boolean) => void;
      isEnabled: () => boolean;
      setMode: (mode: string) => void;
      setPlaying: (playing: boolean) => void;
      setComments: (trackId: string | null, comments: unknown[]) => void;
      clear: () => void;
    };
    lyricsAPI: {
      onUpdate: (callback: (state: LyricState) => void) => void;
      onError: (callback: (message: string) => void) => void;
      onHint: (callback: (message: string) => void) => void;
      getState: () => Promise<LyricState>;
      setOffset: (seconds: number) => void;
      syncToLine: (lineTime: number) => Promise<number>;
      refresh: () => void;
      closeWindow: () => void;
      minimizeWindow: () => void;
      setDisplayMode: (mode: string) => void;
      invalidate: () => void;
    };
  }
}

export {};
