/**
 * Spotify catalog search for Kevo using the free Client Credentials flow.
 * Inspired by music search in Alexa/Siri/Google Assistant and Spotify's documented Web API.
 * No proprietary code copied. Requires user-provided Client ID/Secret in settings (stored locally).
 * https://developer.spotify.com/documentation/web-api/concepts/client-credentials
 */

export interface SpotifyTrack {
  id: string;
  name: string;
  artist: string;
  album?: string;
  previewUrl?: string | null;
  externalUrl: string;
}

export async function searchSpotifyTracks(
  query: string,
  clientId: string,
  clientSecret: string,
  limit = 5
): Promise<SpotifyTrack[]> {
  if (!query.trim() || !clientId || !clientSecret) return [];
  try {
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
      },
      body: 'grant_type=client_credentials',
    });
    if (!tokenRes.ok) return [];
    const { access_token } = await tokenRes.json();
    const searchRes = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=${limit}`,
      { headers: { Authorization: `Bearer ${access_token}` } }
    );
    if (!searchRes.ok) return [];
    const data = await searchRes.json();
    return (data.tracks?.items || []).map((t: any) => ({
      id: t.id,
      name: t.name,
      artist: t.artists?.[0]?.name || 'Unknown',
      album: t.album?.name,
      previewUrl: t.preview_url,
      externalUrl: t.external_urls?.spotify || '',
    }));
  } catch {
    return [];
  }
}

/** Format search results for speech. */
export function formatSpotifyResults(tracks: SpotifyTrack[]): string {
  if (!tracks.length) return 'No tracks found on Spotify.';
  const lines = tracks.slice(0, 3).map(
    (t, i) => `${i + 1}. ${t.name} by ${t.artist}`
  );
  return `I found ${tracks.length} tracks. ${lines.join('. ')}.`;
}
