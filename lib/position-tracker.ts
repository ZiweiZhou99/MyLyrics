import { execFile } from 'child_process';
import { promisify } from 'util';
import {
  formatProgressHint,
  readPlayerStateFromNeteaseUI,
  shouldHintAccessibility,
} from './netease-progress';
import { NowPlayingSnapshot } from './netease-monitor';

const execFileAsync = promisify(execFile);

export interface PositionUpdate {
  position: number;
  isPlaying: boolean;
  source: 'ui' | 'media-remote' | 'estimated';
}

export class PositionTracker {
  private trackId: string | null = null;
  private songStartAt = Date.now();
  private frozenPosition = 0;
  private isPlaying = true;
  private offsetSeconds = 0;
  private useMediaRemote = false;
  private lastUiPosition = -1;
  private lastRawPosition = 0;
  private lastSource: PositionUpdate['source'] = 'estimated';
  private tickInFlight = false;
  private timer: NodeJS.Timeout | null = null;
  private onUpdate: (update: PositionUpdate) => void;
  private onHint?: (message: string) => void;

  constructor(onUpdate: (update: PositionUpdate) => void, onHint?: (message: string) => void) {
    this.onUpdate = onUpdate;
    this.onHint = onHint;
  }

  async start(): Promise<void> {
    this.useMediaRemote = await this.detectMediaRemote();
    this.timer = setInterval(() => void this.tick(), 300);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setOffset(seconds: number): void {
    this.offsetSeconds = seconds;
    this.emitPosition(this.lastRawPosition, this.lastSource);
  }

  syncToLineTime(lineTime: number): number {
    this.offsetSeconds = lineTime - this.lastRawPosition;
    this.emitPosition(this.lastRawPosition, this.lastSource);
    return this.offsetSeconds;
  }

  getOffset(): number {
    return this.offsetSeconds;
  }

  onTrackChange(snapshot: NowPlayingSnapshot): void {
    this.trackId = snapshot.track.id;
    this.songStartAt = snapshot.playStartedAt;
    this.frozenPosition = 0;
    this.isPlaying = true;
    this.offsetSeconds = 0;
    this.lastUiPosition = -1;
    this.lastRawPosition = 0;
    this.lastSource = 'estimated';
  }

  private getEstimatedPosition(): number {
    if (!this.isPlaying) return this.frozenPosition;
    return Math.max(0, (Date.now() - this.songStartAt) / 1000);
  }

  private async detectMediaRemote(): Promise<boolean> {
    if (process.platform !== 'darwin') return false;
    try {
      await execFileAsync('which', ['media-control']);
      return true;
    } catch {
      return false;
    }
  }

  private emitPosition(position: number, source: PositionUpdate['source']): void {
    this.lastRawPosition = position;
    this.lastSource = source;
    this.onUpdate({
      position: Math.max(0, position + this.offsetSeconds),
      isPlaying: this.isPlaying,
      source,
    });
  }

  private applyUiState(position: number | null, isPlaying: boolean): void {
    const now = Date.now();
    const hasProgress = position !== null;

    if (hasProgress) {
      const jumped = this.lastUiPosition >= 0 && Math.abs(position - this.lastUiPosition) > 1.2;
      const moved = this.lastUiPosition < 0 || position !== this.lastUiPosition;

      if (moved || jumped) {
        this.lastUiPosition = position;
        this.frozenPosition = position;
        this.songStartAt = now - (position - this.offsetSeconds) * 1000;
      }
    }

    const wasPlaying = this.isPlaying;
    this.isPlaying = isPlaying;

    if (!isPlaying) {
      this.frozenPosition = hasProgress ? position! : this.getEstimatedPosition();
      this.songStartAt = now;
    } else if (!wasPlaying && !hasProgress) {
      this.songStartAt = now - (this.frozenPosition - this.offsetSeconds) * 1000;
    }

    const emitted = hasProgress ? position! : this.getEstimatedPosition();
    this.emitPosition(emitted, 'ui');
  }

  private async tick(): Promise<void> {
    if (!this.trackId || this.tickInFlight) return;
    this.tickInFlight = true;

    try {
      const ui = await readPlayerStateFromNeteaseUI({ includeProgress: true });
      if (ui) {
        this.applyUiState(ui.hasProgress ? ui.position : null, ui.isPlaying);
        return;
      }

      if (shouldHintAccessibility()) {
        const hint = formatProgressHint();
        if (hint) this.onHint?.(hint);
      }

      if (this.useMediaRemote) {
        const remote = await this.queryMediaRemote();
        if (remote) {
          this.isPlaying = remote.isPlaying;
          this.frozenPosition = remote.position - this.offsetSeconds;
          if (this.isPlaying) {
            this.songStartAt = Date.now() - this.frozenPosition * 1000;
          }
          this.emitPosition(this.frozenPosition, 'media-remote');
          return;
        }
      }

      this.emitPosition(this.getEstimatedPosition(), 'estimated');
    } finally {
      this.tickInFlight = false;
    }
  }

  private async queryMediaRemote(): Promise<PositionUpdate | null> {
    try {
      const { stdout } = await execFileAsync('media-control', ['get'], { timeout: 1500 });
      const data = JSON.parse(stdout) as {
        playing?: boolean;
        elapsedTime?: number;
        elapsedTimeMicros?: number;
      };

      const positionMicros =
        data.elapsedTimeMicros ?? (data.elapsedTime ? data.elapsedTime * 1_000_000 : 0);

      return {
        position: positionMicros / 1_000_000,
        isPlaying: data.playing ?? true,
        source: 'media-remote',
      };
    } catch {
      return null;
    }
  }
}
