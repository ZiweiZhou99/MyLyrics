import { parseLrc, mergeLyrics, LyricLine, SongComment } from './lrc';

const API_HEADERS = {
  Referer: 'https://music.163.com/',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
};

interface RawComment {
  commentId?: number;
  content?: string;
  likedCount?: number;
  user?: { nickname?: string };
}

function normalizeCommentText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function mapRawComment(raw: RawComment): SongComment | null {
  const content = normalizeCommentText(raw.content ?? '');
  if (!content || content.length < 2) return null;

  return {
    id: String(raw.commentId ?? content.slice(0, 24)),
    content: content.length > 80 ? `${content.slice(0, 80)}…` : content,
    nickname: raw.user?.nickname ?? '网友',
    likedCount: raw.likedCount ?? 0,
  };
}

export async function fetchComments(songId: string, limit = 60): Promise<SongComment[]> {
  const threadId = `R_SO_4_${songId}`;
  const pageSize = 40;

  const fetchPage = async (offset: number) => {
    const url = `https://music.163.com/api/v1/resource/comments/${threadId}?limit=${pageSize}&offset=${offset}`;
    const response = await fetch(url, { headers: API_HEADERS });
    if (!response.ok) return { hotComments: [] as RawComment[], comments: [] as RawComment[] };
    return (await response.json()) as { hotComments?: RawComment[]; comments?: RawComment[] };
  };

  const [first, second] = await Promise.all([fetchPage(0), fetchPage(pageSize)]);

  const seen = new Set<string>();
  const result: SongComment[] = [];

  for (const raw of [
    ...(first.hotComments ?? []),
    ...(first.comments ?? []),
    ...(second.hotComments ?? []),
    ...(second.comments ?? []),
  ]) {
    const comment = mapRawComment(raw);
    if (!comment || seen.has(comment.id)) continue;
    seen.add(comment.id);
    result.push(comment);
    if (result.length >= limit) break;
  }

  return result.sort((a, b) => b.likedCount - a.likedCount);
}

export interface LyricResult {
  lines: LyricLine[];
  hasTranslation: boolean;
}

export async function fetchLyrics(songId: string): Promise<LyricResult> {
  const url = `https://music.163.com/api/song/lyric?os=pc&id=${songId}&lv=-1&tv=-1`;
  const response = await fetch(url, { headers: API_HEADERS });
  if (!response.ok) {
    throw new Error(`歌词请求失败: ${response.status}`);
  }

  const data = (await response.json()) as {
    lrc?: { lyric?: string };
    tlyric?: { lyric?: string };
  };

  const original = data.lrc?.lyric ? parseLrc(data.lrc.lyric) : [];
  const translated = data.tlyric?.lyric ? parseLrc(data.tlyric.lyric) : [];
  const lines = mergeLyrics(original, translated);

  return {
    lines,
    hasTranslation: translated.length > 0,
  };
}

export async function searchSongId(name: string, artist: string): Promise<string | null> {
  const query = encodeURIComponent(`${name} ${artist}`);
  const url = `https://music.163.com/api/search/get/web?s=${query}&type=1&offset=0&limit=5`;
  const response = await fetch(url, { headers: API_HEADERS });
  if (!response.ok) return null;

  const data = (await response.json()) as {
    result?: { songs?: Array<{ id: number; name: string; artists: Array<{ name: string }> }> };
  };

  const songs = data.result?.songs ?? [];
  if (songs.length === 0) return null;

  const normalizedName = name.toLowerCase().trim();
  const match =
    songs.find((s) => s.name.toLowerCase().trim() === normalizedName) ??
    songs.find((s) => s.name.toLowerCase().includes(normalizedName)) ??
    songs[0];

  return String(match.id);
}
