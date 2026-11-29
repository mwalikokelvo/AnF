/**
 * Kevo daily briefing — aggregates weather, shopping, reminders and history.
 * Inspired by Alexa/Siri morning routines and OVOS skill composition.
 * All inputs are plain strings/numbers already produced by existing Kevo modules.
 */

export interface BriefingInputs {
  weather?: string;
  shoppingCount?: number;
  reminderCount?: number;
  historyFact?: string;
  greeting?: string;
}

export function buildDailyBriefing(inputs: BriefingInputs): string {
  const parts: string[] = [];
  const g = (inputs.greeting || 'Good morning').replace(/[.!?]+$/, '');
  parts.push(`${g}, sir.`);

  if (inputs.weather && inputs.weather.trim()) {
    parts.push(inputs.weather.trim().replace(/[.!?]+$/, '') + '.');
  }

  const shop = Number(inputs.shoppingCount) || 0;
  if (shop > 0) {
    parts.push(`You have ${shop} ${shop === 1 ? 'item' : 'items'} on your shopping list.`);
  } else {
    parts.push('Your shopping list is clear.');
  }

  const rem = Number(inputs.reminderCount) || 0;
  if (rem > 0) {
    parts.push(`There ${rem === 1 ? 'is' : 'are'} ${rem} reminder${rem === 1 ? '' : 's'} waiting.`);
  }

  if (inputs.historyFact && inputs.historyFact.trim()) {
    parts.push(`Today in history: ${inputs.historyFact.trim().replace(/[.!?]+$/, '')}.`);
  }

  parts.push('How can I help you today?');
  return parts.join(' ');
}
