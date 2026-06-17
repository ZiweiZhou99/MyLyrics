import { contextBridge, ipcRenderer } from 'electron';
import { LyricState } from '../lib/lrc';

contextBridge.exposeInMainWorld('lyricsAPI', {
  onUpdate: (callback: (state: LyricState) => void) => {
    ipcRenderer.on('lyrics:update', (_event, state: LyricState) => callback(state));
  },
  onError: (callback: (message: string) => void) => {
    ipcRenderer.on('lyrics:error', (_event, message: string) => callback(message));
  },
  onHint: (callback: (message: string) => void) => {
    ipcRenderer.on('lyrics:hint', (_event, message: string) => callback(message));
  },
  getState: (): Promise<LyricState> => ipcRenderer.invoke('lyrics:get-state'),
  setOffset: (seconds: number) => ipcRenderer.send('lyrics:set-offset', seconds),
  syncToLine: (lineTime: number): Promise<number> => ipcRenderer.invoke('lyrics:sync-to-line', lineTime),
  refresh: () => ipcRenderer.send('lyrics:refresh'),
  closeWindow: () => ipcRenderer.send('window:close'),
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  setDisplayMode: (mode: string) => ipcRenderer.send('window:set-display-mode', mode),
  invalidate: () => ipcRenderer.send('window:invalidate'),
});
