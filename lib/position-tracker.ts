import { execFile } from 'child_process';
import { promisify } from 'util';
import { NowPlayingSnapshot } from './netease-monitor';

const execFileAsync = promisify(execFile);

export interface PositionUpdate {
  position: number;
  isPlaying: boolean;
  source: 'media-remote' | 'estimated';
}

export class PositionTracker {
  private trackId: string | null = null;
  private songStartAt = Date.now();
  private lastSnapshotAt = Date.now();
  private isPlaying = true;
  private offsetSeconds = 0;
  private useMediaRemote = false;
  private timer: NodeJS.Timeout | null = null;
  private onUpdate: (update: PositionUpdate) => void;

  constructor(onUpdate: (update: PositionUpdate) => void) {
    this.onUpdate = onUpdate;
  }

  async start(): Promise<void> {
    this.useMediaRemote = await this.detectMediaRemote();
    this.timer = setInterval(() => void this.tick(), 200);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setOffset(seconds: number): void {
    this.offsetSeconds = seconds;
  }

  onTrackChange(snapshot: NowPlayingSnapshot): void {
    this.trackId = snapshot.track.id;
    this.songStartAt = snapshot.playStartedAt;
    this.lastSnapshotAt = snapshot.changedAt;
    this.isPlaying = true;
    this.offsetSeconds = 0;
  }

  private async detectMediaRemote(): Promise<boolean> {
    try {
      await execFileAsync('which', ['media-control']);
      return true;
    } catch {
      return false;
    }
  }

  private async tick(): Promise<void> {
    if (!this.trackId) return;

    if (this.useMediaRemote) {
      const remote = await this.queryMediaRemote();
      if (remote) {
        this.onUpdate(remote);
        return;
      }
    }

    const elapsed = (Date.now() - this.songStartAt) / 1000 + this.offsetSeconds;
    this.onUpdate({
      position: Math.max(0, elapsed),
      isPlaying: this.isPlaying,
      source: 'estimated',
    });
  }

  private async queryMediaRemote(): Promise<PositionUpdate | null> {
    try {
      const { stdout } = await execFileAsync('media-control', ['get'], { timeout: 1500 });
      const data = JSON.parse(stdout) as {
        title?: string;
        playing?: boolean;
        elapsedTime?: number;
        elapsedTimeMicros?: number;
      };

      const positionMicros = data.elapsedTimeMicros ?? (data.elapsedTime ? data.elapsedTime * 1_000_000 : 0);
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
