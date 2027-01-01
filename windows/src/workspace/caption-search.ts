// Caption search over the user's own captions only. Media without
// captions is labelled missing, never given an invented transcript.
// Engine only until wired into the media shelf; device UNVERIFIED.

export interface CaptionCue {
  startSeconds: number;
  text: string;
}

export interface MediaItem {
  id: string;
  title: string;
  captions?: CaptionCue[] | null;
}

export interface CaptionHit {
  mediaId: string;
  title: string;
  startSeconds: number;
  text: string;
}

export function searchCaptions(items: MediaItem[], query: string) {
  const needle = typeof query === "string" ? query.trim().toLowerCase() : "";
  const hits: CaptionHit[] = [];
  const missingCaptions: string[] = [];
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item.id !== "string") continue;
    const rawCues = Array.isArray(item.captions) ? item.captions : null;
    const cues = rawCues
      ? rawCues.filter(
          (cue) =>
            cue &&
            typeof cue.text === "string" &&
            cue.text.trim() !== "" &&
            Number.isFinite(cue.startSeconds) &&
            cue.startSeconds >= 0,
        )
      : null;
    if (!cues || cues.length === 0) {
      missingCaptions.push(item.id);
      continue;
    }
    if (!needle) continue;
    for (const cue of cues) {
      if (cue.text.toLowerCase().includes(needle)) {
        hits.push({
          mediaId: item.id,
          title: typeof item.title === "string" ? item.title : "",
          startSeconds: cue.startSeconds,
          text: cue.text,
        });
      }
    }
  }
  return {
    hits,
    missingCaptions,
    label: needle
      ? `${hits.length} caption hit(s); ${missingCaptions.length} item(s) have no captions.`
      : "Enter a search term.",
  };
}
