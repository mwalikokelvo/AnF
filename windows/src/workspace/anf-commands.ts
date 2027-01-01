/**
 * AnF commands for the global Ctrl/Cmd+K command palette (AnF -> AnF).
 *
 * The same execution context the voice agent uses (`JarvisActionContext`) backs typed palette
 * commands and spoken voice commands, so "play music" typed or spoken runs the same path.
 */

import type { JarvisActionContext } from './jarvis/voice/jarvis-voice-agent';

export interface PaletteCommand {
  label: string;
  run: () => void;
}

/** Voice commands the owner can fire from the global command palette. All are safe no-ops without context. */
export function anfCommands(ctx?: JarvisActionContext | null): PaletteCommand[] {
  const playMusic = () => ctx?.playMusic?.();
  const pauseMusic = () => ctx?.pauseMusic?.();
  const nextTrack = () => ctx?.nextTrack?.();
  const previousTrack = () => ctx?.previousTrack?.();
  const switchTo = (view: string) => () => { ctx?.switchView?.(view); };
  return [
    { label: 'AnF · play music', run: () => { playMusic(); } },
    { label: 'AnF · pause music', run: () => { pauseMusic(); } },
    { label: 'AnF · next track', run: () => { nextTrack(); } },
    { label: 'AnF · previous track', run: () => { previousTrack(); } },
    { label: 'AnF · open Music Hub', run: switchTo('music') },
    { label: 'AnF · open AnF desk', run: switchTo('jarvis') },
  ];
}
