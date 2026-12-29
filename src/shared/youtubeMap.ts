export interface MapClip {
  url: string;
  start: number;
  seconds: number;
}

export type ClipError = 'invalid' | 'tools' | 'source' | 'range' | 'convert' | 'folder' | 'busy' | 'cancelled';
export type ClipResult = { path: string } | { error: ClipError };

// Never forward playlists, URL parameters or arbitrary hosts to the downloader.
export function youtubeId(input: string): string | null {
  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^(www|m)\./, '');
    const id = host === 'youtu.be' ? url.pathname.slice(1)
      : host !== 'youtube.com' ? null
      : url.pathname === '/watch' ? url.searchParams.get('v')
      : /^\/(?:shorts|embed)\/([^/]+)$/.exec(url.pathname)?.[1];
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
