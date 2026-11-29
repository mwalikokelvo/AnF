/**
 * Kevo “What was I reading?” — queries local library / vault for last opened book.
 * Privacy-first, all local.
 */
export interface ReadingProgress {
  title: string;
  progressPercent: number;
  lastOpened: number;
  shelf?: string;
}

export async function getLastReading(): Promise<ReadingProgress | null> {
  // Placeholder: in real wiring, query vault or library-data.ts
  // For now, return structured example that tests can mock.
  try {
    // Would call Bridge or library store here
    return null; // implement with actual store in full integration
  } catch {
    return null;
  }
}

export function formatReadingResume(progress: ReadingProgress | null): string {
  if (!progress) return 'You have no recent reading recorded, sir. Open a book and I will remember it.';
  const pct = Math.round(progress.progressPercent);
  return `You were last reading "${progress.title}" at ${pct}% progress, sir. Would you like to continue?`;
}
