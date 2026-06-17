import { TrackInfo } from './lrc';

export interface RawTrackJson {
  id?: string | number;
  name?: string;
  duration?: number;
  dt?: number;
  artists?: Array<{ name: string }>;
  ar?: Array<{ name: string }>;
  album?: { name?: string; picUrl?: string };
  al?: { name?: string; picUrl?: string; pic?: number };
}

export function trackFromRaw(data: RawTrackJson): TrackInfo {
  const artists = (data.artists ?? data.ar ?? []).map((a) => a.name).join(' / ');
  const album = data.album ?? data.al;
  const duration = data.duration ?? data.dt ?? 0;

  return {
    id: String(data.id ?? ''),
    name: data.name ?? '',
    artists,
    album: album?.name ?? '',
    duration,
    picUrl: album?.picUrl,
  };
}
