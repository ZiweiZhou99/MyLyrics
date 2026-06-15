import { parseLrc, mergeLyrics, LyricLine } from './lrc';

const API_HEADERS = {
  Referer: 'https://music.163.com/',
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
};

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
