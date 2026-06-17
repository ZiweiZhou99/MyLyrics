import { execFile } from 'child_process';
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

function scriptPath(name: string): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'scripts', name);
  }
  return path.join(__dirname, '../../scripts', name);
}

const PLAY_STATE_SCRIPT = () => scriptPath('read-netease-play-state.jxa');
const PROGRESS_TIME_SCRIPT = () => scriptPath('read-netease-progress-time.jxa');

export interface UIPlayerState {
  position: number | null;
  duration: number | null;
  isPlaying: boolean;
  rawTime: string;
  hasProgress: boolean;
}

export function parseTimePart(part: string): number | null {
  const trimmed = part.trim();
  const match = trimmed.match(/^(\d+):(\d{1,2})$/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

export function parseProgressText(text: string): { position: number; duration: number } | null {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned.includes('/')) return null;

  const [currentPart, totalPart] = cleaned.split('/').map((s) => s.trim());
  const position = parseTimePart(currentPart);
  const duration = parseTimePart(totalPart);

  if (position === null || duration === null || duration <= 0) return null;
  return { position, duration };
}

let lastReadFailedAt = 0;
let lastHintAt = 0;
let accessibilityAppName = 'Electron';
let cachedPlayState: 'playing' | 'paused' | 'unknown' | 'missing' = 'unknown';
let cachedProgressText = '';
let lastPlayPollAt = 0;
let lastProgressPollAt = 0;

export function setAccessibilityAppName(name: string): void {
  accessibilityAppName = name;
}

async function readPlayStateFlag(): Promise<'playing' | 'paused' | 'unknown' | 'missing'> {
  const script = PLAY_STATE_SCRIPT();
  if (!fs.existsSync(script)) return 'missing';

  const { stdout } = await execFileAsync('osascript', ['-l', 'JavaScript', script], {
    timeout: 2500,
  });

  const flag = stdout.trim();
  if (flag === 'missing') return 'missing';
  if (flag === 'playing' || flag === 'paused') return flag;
  return 'unknown';
}

async function readProgressTimeText(): Promise<string> {
  const script = PROGRESS_TIME_SCRIPT();
  if (!fs.existsSync(script)) return '';

  const { stdout } = await execFileAsync('osascript', ['-l', 'JavaScript', script], {
    timeout: 3500,
  });

  return stdout.trim();
}

export async function readPlayerStateFromNeteaseUI(options?: {
  includeProgress?: boolean;
}): Promise<UIPlayerState | null> {
  const includeProgress = options?.includeProgress ?? true;
  const now = Date.now();

  try {
    if (now - lastPlayPollAt >= 250) {
      cachedPlayState = await readPlayStateFlag();
      lastPlayPollAt = now;
    }

    if (cachedPlayState === 'missing') return null;

    if (includeProgress && now - lastProgressPollAt >= 600) {
      cachedProgressText = await readProgressTimeText();
      lastProgressPollAt = now;
    }

    const parsed = cachedProgressText ? parseProgressText(cachedProgressText) : null;

    if (cachedPlayState === 'unknown' && !parsed) return null;

    const isPlaying =
      cachedPlayState === 'playing' || (cachedPlayState === 'unknown' && parsed !== null);

    return {
      position: parsed?.position ?? null,
      duration: parsed?.duration ?? null,
      isPlaying,
      rawTime: cachedProgressText,
      hasProgress: parsed !== null,
    };
  } catch {
    lastReadFailedAt = Date.now();
    return null;
  }
}

export function shouldHintAccessibility(): boolean {
  return lastReadFailedAt > 0 && Date.now() - lastReadFailedAt < 60_000;
}

export function formatProgressHint(): string {
  if (Date.now() - lastHintAt < 15_000) return '';
  lastHintAt = Date.now();
  return `进度同步需要辅助功能权限：请在「系统设置 → 隐私与安全性 → 辅助功能」中允许「${accessibilityAppName}」或「Electron」（npm start 时），并保持网易云正在播放`;
}
