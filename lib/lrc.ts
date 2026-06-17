export interface LyricLine {
  time: number;
  text: string;
  translation?: string;
}

export interface TrackInfo {
  id: string;
  name: string;
  artists: string;
  album: string;
  duration: number;
  picUrl?: string;
}

export interface PlaybackState {
  track: TrackInfo | null;
  position: number;
  isPlaying: boolean;
}

export interface SongComment {
  id: string;
  content: string;
  nickname: string;
  likedCount: number;
}

export interface LyricState {
  track: TrackInfo | null;
  lines: LyricLine[];
  position: number;
  isPlaying: boolean;
  hasTranslation: boolean;
  lyricsLoaded: boolean;
  comments: SongComment[];
  commentsLoaded: boolean;
  syncSource?: 'ui' | 'media-remote' | 'estimated';
}

const LRC_TIME = /\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/;

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];

  for (const rawLine of lrc.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    const matches = [...line.matchAll(/\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g)];
    if (matches.length === 0) continue;

    const text = line.replace(/\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g, '').trim();
    if (!text || text.startsWith('作词') || text.startsWith('作曲') || text.startsWith('by:')) {
      continue;
    }

    for (const match of matches) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const ms = match[3] ? parseInt(match[3].padEnd(3, '0').slice(0, 3), 10) : 0;
      lines.push({ time: minutes * 60 + seconds + ms / 1000, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

export function mergeLyrics(original: LyricLine[], translated: LyricLine[]): LyricLine[] {
  if (translated.length === 0) return original;

  const result = original.map((line) => ({ ...line }));
  let ti = 0;

  for (let i = 0; i < result.length; i++) {
    while (ti < translated.length - 1 && translated[ti + 1].time <= result[i].time + 0.5) {
      ti++;
    }
    if (Math.abs(translated[ti].time - result[i].time) <= 2) {
      result[i].translation = translated[ti].text;
    }
  }

  return result;
}

export function getCurrentLineIndex(lines: LyricLine[], position: number): number {
  if (lines.length === 0) return -1;

  let index = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= position + 0.05) {
      index = i;
    } else {
      break;
    }
  }
  return index;
}

export function isLikelyEnglish(text: string): boolean {
  const letters = text.replace(/[^a-zA-Z]/g, '');
  const cjk = text.replace(/[^\u4e00-\u9fff]/g, '');
  return letters.length > cjk.length * 2;
}

export function parseTimeTag(line: string): number | null {
  const match = line.match(LRC_TIME);
  if (!match) return null;
  const minutes = parseInt(match[1], 10);
  const seconds = parseInt(match[2], 10);
  const ms = match[3] ? parseInt(match[3].padEnd(3, '0').slice(0, 3), 10) : 0;
  return minutes * 60 + seconds + ms / 1000;
}
