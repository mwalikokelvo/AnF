import { invoke } from '@tauri-apps/api/core';

export type AnFRoutineStep = {
  action: string;
  target: string;
  label: string;
};

export type AnFRoutinePlan = {
  name: string;
  steps: AnFRoutineStep[];
  resolvedUtterance: string;
};

export type AnFIntentMatch = {
  intent: string;
  entity: string | null;
  confidence: number;
};

export async function matchAnFIntent(
  utterance: string,
  candidates: string[] = [],
): Promise<AnFIntentMatch | null> {
  return invoke<AnFIntentMatch | null>('anf_match_intent', {
    utterance,
    candidates,
  });
}

export type AnFSelectionAction = {
  action: string;
  prompt: string;
  selectionChars: number;
  truncated: boolean;
};

export type VoiceLatencyStats = {
  sampleCount: number;
  p50TotalMs: number;
  p95TotalMs: number;
};

export async function planSelectionAction(
  utterance: string,
  selection: string,
): Promise<AnFSelectionAction> {
  return invoke<AnFSelectionAction>('anf_plan_selection_action', {
    utterance,
    selection,
  });
}

export async function recordVoiceTiming(
  sttMs: number,
  intentMs: number,
  ttsMs: number,
): Promise<VoiceLatencyStats> {
  return invoke<VoiceLatencyStats>('anf_record_voice_timing', {
    sttMs,
    intentMs,
    ttsMs,
  });
}

export type AnFPaletteCommand = {
  id: string;
  title: string;
  category: string;
  shortcut: string;
  keywords: string;
};

export async function searchAnFCommands(query = ''): Promise<AnFPaletteCommand[]> {
  return invoke<AnFPaletteCommand[]>('anf_search_commands', { query });
}

export async function pushAnFContextEntity(
  kind: 'file' | 'note' | 'track' | 'book',
  value: string,
): Promise<void> {
  return invoke('anf_push_context_entity', { kind, value });
}

export async function resolveContextualUtterance(utterance: string): Promise<string> {
  return invoke<string>('anf_resolve_contextual_utterance', { utterance });
}

/** Atomically bumps the Rust barge-in epoch to cancel any in-flight AnF speech/stream. */
export async function bargeInInterrupt(): Promise<number> {
  return invoke<number>('anf_barge_in_interrupt');
}

export async function resolveAnFAnaphora(
  utterance: string,
  lastEntity?: string | null,
): Promise<string> {
  return invoke<string>('anf_resolve_anaphora', {
    utterance,
    lastEntity: lastEntity ?? null,
  });
}

export async function resolveAnFRoutine(
  utterance: string,
  lastEntity?: string | null,
): Promise<AnFRoutinePlan | null> {
  return invoke<AnFRoutinePlan | null>('anf_resolve_routine', {
    utterance,
    lastEntity: lastEntity ?? null,
  });
}

export type AnFReminder = {
  id: string;
  message: string;
  trigger_at: number;
  created_at: number;
  fired: boolean;
  recurring?: string;
};

export async function snoozeAnFReminder(
  idOrQuery: string,
  duration = '10 minutes',
): Promise<AnFReminder | null> {
  return invoke<AnFReminder | null>('anf_schedule_snooze_reminder', {
    id_or_query: idOrQuery,
    duration,
  });
}

export type CustomShortcutBinding = {
  id: string;
  title?: string;
  shortcut: string;
};

export type ShortcutConflict = {
  normalizedShortcut: string;
  commandIds: string[];
  titles: string[];
};

export async function detectShortcutConflicts(
  customBindings: CustomShortcutBinding[] = [],
): Promise<ShortcutConflict[]> {
  return invoke<ShortcutConflict[]>('anf_detect_shortcut_conflicts', {
    customBindings,
  });
}

export type AnFRecallMatch = {
  kind: 'fact' | 'turn' | string;
  id: string;
  text: string;
  categoryOrRole: string;
  score: number;
  at: number;
};

export async function recallAnFMemory(query: string, limit = 8): Promise<AnFRecallMatch[]> {
  if (!query.trim()) return [];
  return invoke<AnFRecallMatch[]>('anf_memory_recall', { query, limit });
}

export type AnFRoutinePreset = {
  id: string;
  name: string;
  triggerPhrase: string;
  description: string;
  stepCount: number;
};

export async function listAnFRoutinePresets(): Promise<AnFRoutinePreset[]> {
  return invoke<AnFRoutinePreset[]>('anf_list_routine_presets');
}
