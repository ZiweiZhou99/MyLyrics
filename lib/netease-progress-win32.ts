import { execFile } from 'child_process';
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import type { UIPlayerState } from './netease-progress-darwin';

const execFileAsync = promisify(execFile);

function scriptPath(name: string): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'scripts', name);
  }
  return path.join(__dirname, '../../scripts', name);
}

const MEDIA_SCRIPT = () => scriptPath('read-windows-media.ps1');

interface SmtcPayload {
  missing?: boolean;
  found?: boolean;
  isPlaying?: boolean;
  position?: number;
  duration?: number;
  appId?: string;
}

let lastReadFailedAt = 0;
let lastHintAt = 0;
let cachedState: UIPlayerState | null = null;
let lastPollAt = 0;

export function setAccessibilityAppName(_name: string): void {
  // Windows uses SMTC, no accessibility permission needed.
}

export async function readPlayerStateFromNeteaseUI(options?: {
  includeProgress?: boolean;
}): Promise<UIPlayerState | null> {
  const includeProgress = options?.includeProgress ?? true;
  const now = Date.now();

  if (cachedState && now - lastPollAt < 250) {
    if (!includeProgress && cachedState.hasProgress) {
      return {
        ...cachedState,
        position: null,
        duration: null,
        hasProgress: false,
        rawTime: '',
      };
    }
    return cachedState;
  }

  const script = MEDIA_SCRIPT();
  if (!fs.existsSync(script)) return null;

  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script],
      { timeout: 4500, windowsHide: true, encoding: 'utf8' }
    );

    const payload = JSON.parse(stdout.trim()) as SmtcPayload;
    lastPollAt = now;

    if (payload.missing || !payload.found) {
      cachedState = null;
      return null;
    }

    const hasProgress =
      includeProgress &&
      typeof payload.position === 'number' &&
      typeof payload.duration === 'number' &&
      payload.duration > 0;

    cachedState = {
      position: hasProgress ? payload.position! : null,
      duration: hasProgress ? payload.duration! : null,
      isPlaying: payload.isPlaying ?? true,
      rawTime: hasProgress
        ? `${formatClock(payload.position!)} / ${formatClock(payload.duration!)}`
        : '',
      hasProgress,
    };

    return cachedState;
  } catch {
    lastReadFailedAt = Date.now();
    cachedState = null;
    return null;
  }
}

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function shouldHintAccessibility(): boolean {
  return lastReadFailedAt > 0 && Date.now() - lastReadFailedAt < 60_000;
}

export function formatProgressHint(): string {
  if (Date.now() - lastHintAt < 15_000) return '';
  lastHintAt = Date.now();
  return '进度同步依赖 Windows 系统媒体控制（SMTC）。请保持网易云正在播放；若无法同步，请在「设置 → 应用 → 已安装的应用 → 网易云音乐 → 高级选项」中允许后台运行，并确认系统未禁用媒体控件';
}

export type { UIPlayerState };
