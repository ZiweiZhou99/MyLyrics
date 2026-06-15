import { LyricState } from '../lib/lrc';

declare global {
  interface Window {
    lyricsAPI: {
      onUpdate: (callback: (state: LyricState) => void) => void;
      onError: (callback: (message: string) => void) => void;
      onHint: (callback: (message: string) => void) => void;
      getState: () => Promise<LyricState>;
      setOffset: (seconds: number) => void;
      refresh: () => void;
      closeWindow: () => void;
      minimizeWindow: () => void;
      setDisplayMode: (mode: string) => void;
      invalidate: () => void;
    };
  }
}

export {};
