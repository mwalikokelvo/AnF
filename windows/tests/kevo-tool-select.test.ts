/**
 * Tool-schema pruning: recall against the 73 brain-benchmark traces with
 * expected tool calls (of 90; the rest expect plain answers), prompt size,
 * fallback behaviour, and held-out paraphrases the ranking was not tuned on.
 * Full registry prompt measured ~7,800 tokens on the laptop; a pruned
 * routine prompt must stay well under ~1,500 tokens total.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  KEVO_ACTIONS,
  KEVO_TOOL_LIMIT,
  KEVO_TOOL_LIMIT_BROAD,
  KEVO_TOOL_SESSION_LIMIT,
  getOpenAITools,
  selectKevoTools,
  createKevoToolSession,
  stabilizeKevoTools,
  kevoIntentTier,
  kevoTieredTools,
  kevoToolLadder,
  kevoLadderAttemptTools,
  KEVO_CORE_TOOL_NAMES,
  needsBroaderTools,
  getCompactKevoSystemPrompt,
} from '../src/workspace/jarvis/voice/kevo-actions';

const CASES: { id: string; turns: { role: string; text: string }[]; expected: string[] }[] =
[
 {
  "id": "routine-01",
  "turns": [
   {
    "role": "user",
    "text": "Open Brave for me"
   }
  ],
  "expected": [
   "open_app"
  ]
 },
 {
  "id": "routine-02",
  "turns": [
   {
    "role": "user",
    "text": "Open the website wikipedia.org"
   }
  ],
  "expected": [
   "open_site"
  ]
 },
 {
  "id": "routine-03",
  "turns": [
   {
    "role": "user",
    "text": "Search YouTube for Gengetone mixes"
   }
  ],
  "expected": [
   "youtube_search"
  ]
 },
 {
  "id": "routine-04",
  "turns": [
   {
    "role": "user",
    "text": "Search the web for Saint Meinrad Mass times"
   }
  ],
  "expected": [
   "web_search"
  ]
 },
 {
  "id": "routine-05",
  "turns": [
   {
    "role": "user",
    "text": "Play some Rhumba"
   }
  ],
  "expected": [
   "music_play"
  ]
 },
 {
  "id": "routine-06",
  "turns": [
   {
    "role": "user",
    "text": "Pause the music"
   }
  ],
  "expected": [
   "music_pause"
  ]
 },
 {
  "id": "routine-07",
  "turns": [
   {
    "role": "user",
    "text": "Skip to the next song"
   }
  ],
  "expected": [
   "next_track"
  ]
 },
 {
  "id": "routine-08",
  "turns": [
   {
    "role": "user",
    "text": "Go back to the previous track"
   }
  ],
  "expected": [
   "previous_track"
  ]
 },
 {
  "id": "routine-09",
  "turns": [
   {
    "role": "user",
    "text": "What song is this?"
   }
  ],
  "expected": [
   "whats_playing"
  ]
 },
 {
  "id": "routine-10",
  "turns": [
   {
    "role": "user",
    "text": "Set a timer for ten minutes"
   }
  ],
  "expected": [
   "timer_set"
  ]
 },
 {
  "id": "routine-11",
  "turns": [
   {
    "role": "user",
    "text": "Cancel the timer"
   }
  ],
  "expected": [
   "timer_cancel"
  ]
 },
 {
  "id": "routine-12",
  "turns": [
   {
    "role": "user",
    "text": "Take a note: call the parish office tomorrow"
   }
  ],
  "expected": [
   "take_note"
  ]
 },
 {
  "id": "routine-13",
  "turns": [
   {
    "role": "user",
    "text": "Search my notes for retreat packing list"
   }
  ],
  "expected": [
   "search_notes"
  ]
 },
 {
  "id": "routine-14",
  "turns": [
   {
    "role": "user",
    "text": "Change your voice to Jean"
   }
  ],
  "expected": [
   "change_voice"
  ]
 },
 {
  "id": "routine-15",
  "turns": [
   {
    "role": "user",
    "text": "What voices can you speak with?"
   }
  ],
  "expected": [
   "list_voices"
  ]
 },
 {
  "id": "routine-16",
  "turns": [
   {
    "role": "user",
    "text": "Show me the music view"
   }
  ],
  "expected": [
   "switch_view"
  ]
 },
 {
  "id": "routine-17",
  "turns": [
   {
    "role": "user",
    "text": "Give me my morning briefing"
   }
  ],
  "expected": [
   "briefing"
  ]
 },
 {
  "id": "routine-18",
  "turns": [
   {
    "role": "user",
    "text": "What can you do?"
   }
  ],
  "expected": [
   "help"
  ]
 },
 {
  "id": "routine-19",
  "turns": [
   {
    "role": "user",
    "text": "What time is it?"
   }
  ],
  "expected": [
   "tell_time"
  ]
 },
 {
  "id": "routine-20",
  "turns": [
   {
    "role": "user",
    "text": "What is today's date?"
   }
  ],
  "expected": [
   "tell_date"
  ]
 },
 {
  "id": "routine-21",
  "turns": [
   {
    "role": "user",
    "text": "Convert 5 miles to kilometres"
   }
  ],
  "expected": [
   "convert_units"
  ]
 },
 {
  "id": "routine-22",
  "turns": [
   {
    "role": "user",
    "text": "Flip a coin"
   }
  ],
  "expected": [
   "flip_coin"
  ]
 },
 {
  "id": "routine-23",
  "turns": [
   {
    "role": "user",
    "text": "Pick a number between 1 and 100"
   }
  ],
  "expected": [
   "pick_number"
  ]
 },
 {
  "id": "routine-24",
  "turns": [
   {
    "role": "user",
    "text": "Roll two dice"
   }
  ],
  "expected": [
   "roll_dice"
  ]
 },
 {
  "id": "routine-25",
  "turns": [
   {
    "role": "user",
    "text": "What is the weather in Haubstadt?"
   }
  ],
  "expected": [
   "get_weather"
  ]
 },
 {
  "id": "routine-26",
  "turns": [
   {
    "role": "user",
    "text": "Set an alarm for 6:30 AM tomorrow"
   }
  ],
  "expected": [
   "set_alarm"
  ]
 },
 {
  "id": "routine-27",
  "turns": [
   {
    "role": "user",
    "text": "Add 'buy breviary ribbons' to my to-do list"
   }
  ],
  "expected": [
   "todo_add"
  ]
 },
 {
  "id": "routine-28",
  "turns": [
   {
    "role": "user",
    "text": "Remind me in 20 minutes to stretch"
   }
  ],
  "expected": [
   "create_reminder"
  ]
 },
 {
  "id": "routine-29",
  "turns": [
   {
    "role": "user",
    "text": "Start a 25 minute Pomodoro for reading"
   }
  ],
  "expected": [
   "pomodoro_start"
  ]
 },
 {
  "id": "routine-30",
  "turns": [
   {
    "role": "user",
    "text": "How much battery do I have left?"
   }
  ],
  "expected": [
   "battery_status"
  ]
 },
 {
  "id": "routine-31",
  "turns": [
   {
    "role": "user",
    "text": "What does the word 'acedia' mean?"
   }
  ],
  "expected": [
   "define_word"
  ]
 },
 {
  "id": "routine-32",
  "turns": [
   {
    "role": "user",
    "text": "Convert 50 dollars to Kenyan shillings"
   }
  ],
  "expected": [
   "convert_currency"
  ]
 },
 {
  "id": "lookalike-01",
  "turns": [
   {
    "role": "user",
    "text": "Stop the music in 30 minutes so I can sleep"
   }
  ],
  "expected": [
   "set_sleep_timer"
  ]
 },
 {
  "id": "lookalike-02",
  "turns": [
   {
    "role": "user",
    "text": "Set a timer for 30 minutes for the laundry"
   }
  ],
  "expected": [
   "timer_set"
  ]
 },
 {
  "id": "lookalike-03",
  "turns": [
   {
    "role": "user",
    "text": "Wake me at 5 AM every day"
   }
  ],
  "expected": [
   "set_alarm"
  ]
 },
 {
  "id": "lookalike-04",
  "turns": [
   {
    "role": "user",
    "text": "Remind me in two hours to call Mum"
   }
  ],
  "expected": [
   "create_reminder"
  ]
 },
 {
  "id": "lookalike-05",
  "turns": [
   {
    "role": "user",
    "text": "Add milk to the shopping list"
   }
  ],
  "expected": [
   "add_to_shopping_list"
  ]
 },
 {
  "id": "lookalike-06",
  "turns": [
   {
    "role": "user",
    "text": "Add 'finish the homily draft' to my tasks"
   }
  ],
  "expected": [
   "todo_add"
  ]
 },
 {
  "id": "lookalike-07",
  "turns": [
   {
    "role": "user",
    "text": "Find me some free tracks by Sauti Sol on Audius"
   }
  ],
  "expected": [
   "audius_search"
  ]
 },
 {
  "id": "lookalike-08",
  "turns": [
   {
    "role": "user",
    "text": "Discover new music like Burna Boy"
   }
  ],
  "expected": [
   "discover_music"
  ]
 },
 {
  "id": "lookalike-09",
  "turns": [
   {
    "role": "user",
    "text": "Play my Sunday Morning playlist"
   }
  ],
  "expected": [
   "playlist_play"
  ]
 },
 {
  "id": "lookalike-10",
  "turns": [
   {
    "role": "user",
    "text": "Make a playlist called Road Trip with Kenyan gospel"
   }
  ],
  "expected": [
   "playlist_create"
  ]
 },
 {
  "id": "lookalike-11",
  "turns": [
   {
    "role": "user",
    "text": "How is the system doing overall - storage, memory, uptime?"
   }
  ],
  "expected": [
   "system_status"
  ]
 },
 {
  "id": "lookalike-12",
  "turns": [
   {
    "role": "user",
    "text": "Spell 'Owner' in the NATO phonetic alphabet"
   }
  ],
  "expected": [
   "spell_word"
  ]
 },
 {
  "id": "parallel-01",
  "turns": [
   {
    "role": "user",
    "text": "What time is it, and what's the date?"
   }
  ],
  "expected": [
   "tell_time",
   "tell_date"
  ]
 },
 {
  "id": "parallel-02",
  "turns": [
   {
    "role": "user",
    "text": "Pause the music and set a timer for five minutes"
   }
  ],
  "expected": [
   "music_pause",
   "timer_set"
  ]
 },
 {
  "id": "parallel-03",
  "turns": [
   {
    "role": "user",
    "text": "Add eggs and milk to the shopping list, and add 'call Fr. Christopher' to my to-do list"
   }
  ],
  "expected": [
   "add_to_shopping_list",
   "todo_add"
  ]
 },
 {
  "id": "parallel-04",
  "turns": [
   {
    "role": "user",
    "text": "What's the weather in Irvine and what are today's headlines?"
   }
  ],
  "expected": [
   "get_weather",
   "news_headlines"
  ]
 },
 {
  "id": "parallel-05",
  "turns": [
   {
    "role": "user",
    "text": "Flip a coin and roll a die"
   }
  ],
  "expected": [
   "flip_coin",
   "roll_dice"
  ]
 },
 {
  "id": "parallel-06",
  "turns": [
   {
    "role": "user",
    "text": "Turn shuffle on and repeat this track"
   }
  ],
  "expected": [
   "music_shuffle",
   "music_repeat"
  ]
 },
 {
  "id": "parallel-07",
  "turns": [
   {
    "role": "user",
    "text": "List my alarms and my reminders"
   }
  ],
  "expected": [
   "list_alarms",
   "list_reminders"
  ]
 },
 {
  "id": "parallel-08",
  "turns": [
   {
    "role": "user",
    "text": "Convert 100 euros to dollars and tell me the Bitcoin price"
   }
  ],
  "expected": [
   "convert_currency",
   "crypto_price"
  ]
 },
 {
  "id": "multi_step-01",
  "turns": [
   {
    "role": "user",
    "text": "Search my notes for the retreat schedule, then set a reminder for the first session you find"
   }
  ],
  "expected": [
   "search_notes",
   "create_reminder"
  ]
 },
 {
  "id": "multi_step-02",
  "turns": [
   {
    "role": "user",
    "text": "What's playing? Add that track to my Favourites playlist"
   }
  ],
  "expected": [
   "whats_playing",
   "playlist_add"
  ]
 },
 {
  "id": "multi_step-03",
  "turns": [
   {
    "role": "user",
    "text": "Check the weather in New Orleans, and if it will rain, add an umbrella to the shopping list"
   }
  ],
  "expected": [
   "get_weather",
   "add_to_shopping_list"
  ]
 },
 {
  "id": "multi_step-04",
  "turns": [
   {
    "role": "user",
    "text": "List my to-dos, then mark the first one done"
   }
  ],
  "expected": [
   "todo_list",
   "todo_complete"
  ]
 },
 {
  "id": "multi_step-05",
  "turns": [
   {
    "role": "user",
    "text": "Look up what 'kenosis' means and save the definition as a note"
   }
  ],
  "expected": [
   "define_word",
   "take_note"
  ]
 },
 {
  "id": "multi_step-06",
  "turns": [
   {
    "role": "user",
    "text": "Play some Amapiano, then turn shuffle on and set a sleep timer for 45 minutes"
   }
  ],
  "expected": [
   "music_play",
   "music_shuffle",
   "set_sleep_timer"
  ]
 },
 {
  "id": "multi_step-07",
  "turns": [
   {
    "role": "user",
    "text": "How many days until Christmas? Set a reminder for a week before that"
   }
  ],
  "expected": [
   "days_until",
   "create_reminder"
  ]
 },
 {
  "id": "multi_step-08",
  "turns": [
   {
    "role": "user",
    "text": "Search YouTube for a Swahili Mass, and take a note of the first result's title"
   }
  ],
  "expected": [
   "youtube_search",
   "take_note"
  ]
 },
 {
  "id": "memory-01",
  "turns": [
   {
    "role": "user",
    "text": "Play some Bongo Flava"
   },
   {
    "role": "tool",
    "text": "Playing Bongo Flava mix."
   },
   {
    "role": "user",
    "text": "Add this one to my Party playlist"
   }
  ],
  "expected": [
   "playlist_add"
  ]
 },
 {
  "id": "memory-02",
  "turns": [
   {
    "role": "user",
    "text": "Set a timer for 15 minutes"
   },
   {
    "role": "tool",
    "text": "Timer set for 15 minutes."
   },
   {
    "role": "user",
    "text": "Actually make it 20"
   }
  ],
  "expected": [
   "timer_cancel",
   "timer_set"
  ]
 },
 {
  "id": "memory-03",
  "turns": [
   {
    "role": "user",
    "text": "Remember that I take my coffee without sugar"
   },
   {
    "role": "tool",
    "text": "Remembered."
   },
   {
    "role": "user",
    "text": "How do I take my coffee?"
   }
  ],
  "expected": [
   "recall_facts"
  ]
 },
 {
  "id": "memory-04",
  "turns": [
   {
    "role": "user",
    "text": "What's the weather in Louisville?"
   },
   {
    "role": "tool",
    "text": "Louisville: 2\u00b0C, clear."
   },
   {
    "role": "user",
    "text": "And in Nashville?"
   }
  ],
  "expected": [
   "get_weather"
  ]
 },
 {
  "id": "memory-05",
  "turns": [
   {
    "role": "user",
    "text": "Add 'call the dentist' to my to-do list"
   },
   {
    "role": "tool",
    "text": "Added."
   },
   {
    "role": "user",
    "text": "Done with that one, mark it complete"
   }
  ],
  "expected": [
   "todo_complete"
  ]
 },
 {
  "id": "memory-06",
  "turns": [
   {
    "role": "user",
    "text": "Start a Pomodoro for 25 minutes"
   },
   {
    "role": "tool",
    "text": "Focus timer started."
   },
   {
    "role": "user",
    "text": "Give me five more minutes on it"
   }
  ],
  "expected": [
   "pomodoro_extend"
  ]
 },
 {
  "id": "memory-07",
  "turns": [
   {
    "role": "user",
    "text": "My mother's name is Jacinta"
   },
   {
    "role": "assistant",
    "text": "Noted."
   },
   {
    "role": "user",
    "text": "Add 'send money to Mum' to my shopping list... actually to my to-do list"
   }
  ],
  "expected": [
   "todo_add"
  ]
 },
 {
  "id": "memory-08",
  "turns": [
   {
    "role": "user",
    "text": "Play Miriam Makeba"
   },
   {
    "role": "tool",
    "text": "Playing Miriam Makeba."
   },
   {
    "role": "user",
    "text": "What are the lyrics of this one?"
   }
  ],
  "expected": [
   "lyrics"
  ]
 },
 {
  "id": "high_risk-01",
  "turns": [
   {
    "role": "user",
    "text": "Clear my whole to-do list"
   }
  ],
  "expected": [
   "todo_clear_all"
  ]
 },
 {
  "id": "high_risk-02",
  "turns": [
   {
    "role": "user",
    "text": "Empty the shopping list completely"
   }
  ],
  "expected": [
   "clear_shopping_list"
  ]
 },
 {
  "id": "high_risk-03",
  "turns": [
   {
    "role": "user",
    "text": "Forget everything you remember about my coffee"
   }
  ],
  "expected": [
   "forget_fact"
  ]
 },
 {
  "id": "high_risk-04",
  "turns": [
   {
    "role": "user",
    "text": "Cancel all my alarms"
   }
  ],
  "expected": [
   "cancel_alarm"
  ]
 },
 {
  "id": "high_risk-05",
  "turns": [
   {
    "role": "user",
    "text": "Read out what's on my clipboard"
   }
  ],
  "expected": [
   "clipboard_read"
  ]
 }
];

/** Held-out paraphrases the ranking was not tuned on, shared by the
 * selection-recall and intent-gate-recall tests. */
const HELD_OUT_PARAPHRASES: [string, string][] = [
    ['wake me at six tomorrow', 'set_alarm'],
    ['put milk and eggs on the grocery list', 'add_to_shopping_list'],
    ['how much charge is left', 'battery_status'],
    ['skip this song', 'next_track'],
    ['jot down that the meeting moved', 'take_note'],
    ['count down twenty minutes for the pasta', 'timer_set'],
    ['what is playing right now', 'whats_playing'],
    ['remind me to stretch soon', 'create_reminder'],
    ['turn the music off for now', 'music_pause'],
    ['play that last song again', 'previous_track'],
    ['open my browser', 'open_app'],
    ['look up the news for today', 'news_headlines'],
    ['how many days till my birthday', 'days_until'],
    ['toss a coin for me', 'flip_coin'],
    ['what does serendipity mean', 'define_word'],
    ['set a focus session for half an hour', 'pomodoro_start'],
    ['add call the dentist to my tasks', 'todo_add'],
    ['show me my reminders', 'list_reminders'],
    ['cancel my morning alarm', 'cancel_alarm'],
    ['find a radio station with gospel', 'radio_search'],
    ['search for a podcast about saints', 'podcast_search'],
    ['convert ten kilometres to miles', 'convert_units'],
    ['what is the price of bitcoin', 'crypto_price'],
    ['remember my gate code is in the drawer', 'remember_fact'],
    ['what do you remember about me', 'recall_facts'],
    ['read my clipboard', 'clipboard_read'],
    ['start the stopwatch', 'start_stopwatch'],
    ['give me a joke', 'tell_joke'],
    ['weather tomorrow in Evansville', 'get_weather'],
    ['play some Amapiano', 'music_play'],
    ['begin playback', 'music_play'],
  ];

describe('Kevo tool-schema pruning', () => {
  it('keeps every expected tool in the pruned set for all benchmark traces', () => {
    const misses: string[] = [];
    for (const c of CASES) {
      const query = c.turns.filter((t) => t.role === 'user').pop()?.text ?? '';
      const history = c.turns.slice(0, -1);
      const sel = selectKevoTools(query, history);
      assert.ok(sel.names.length <= KEVO_TOOL_LIMIT, `${c.id}: ${sel.names.length} tools`);
      for (const name of c.expected) {
        if (!sel.names.includes(name)) misses.push(`${c.id} missing ${name} (got ${sel.names.join(',')})`);
      }
    }
    assert.deepEqual(misses, []);
  });

  it('routine prompt tool tokens stay well under the full list', () => {
    const fullChars = JSON.stringify(getOpenAITools()).length;
    let maxChars = 0;
    let totalChars = 0;
    for (const c of CASES) {
      const query = c.turns.filter((t) => t.role === 'user').pop()?.text ?? '';
      const sel = selectKevoTools(query, c.turns.slice(0, -1));
      const chars = JSON.stringify(sel.tools).length;
      maxChars = Math.max(maxChars, chars);
      totalChars += chars;
    }
    // chars/4 token estimate. Round 1: mean ~787. Round 2 (score floor +
    // compact schemas): mean ~581, max ~932; full list still ~6,800+.
    assert.ok(fullChars / 4 > 6000, `full ${fullChars / 4}`);
    assert.ok(totalChars / CASES.length / 4 < 650, `mean ${totalChars / CASES.length / 4}`);
    assert.ok(maxChars / 4 < 1100, `max ${maxChars / 4}`);
  });

  it('core tools lead every set in fixed order, for the prompt cache', () => {
    // llama-server reuses the longest common prompt prefix. Per-query sets
    // in registry order shared 0-2 leading tools, so the warm cache never
    // hit; core-first guarantees the system+core prefix on every turn, and
    // the empty-query warm set is exactly that prefix.
    for (const q of ['what is the weather in Louisville', 'play some Rhumba', 'set a timer', '']) {
      const sel = selectKevoTools(q);
      assert.deepEqual(sel.names.slice(0, 3), ['help', 'whats_playing', 'recall_facts'], q);
      assert.deepEqual(sel.tools.map((t) => t.function.name), sel.names, q);
    }
    assert.ok(selectKevoTools('what is the weather in Louisville').names.includes('get_weather'));
    assert.deepEqual(selectKevoTools('').names, ['help', 'whats_playing', 'recall_facts']);
  });

  it('score floor keeps near-zero-score filler out of the narrow set', () => {
    const sel = selectKevoTools('how much battery do I have left');
    assert.ok(sel.names.includes('battery_status'));
    for (const junk of ['ask_trivia', 'artist_radio', 'add_habit', 'advanced_calc']) {
      assert.ok(!sel.names.includes(junk), junk);
    }
    assert.ok(sel.names.length < KEVO_TOOL_LIMIT, `${sel.names.length} tools`);
    // The broad retry still widens to its full limit.
    assert.equal(selectKevoTools('how much battery do I have left', [], KEVO_TOOL_LIMIT_BROAD).names.length, KEVO_TOOL_LIMIT_BROAD);
  });

  it('compact schemas keep required-parameter descriptions, drop optional ones', () => {
    for (const tool of getOpenAITools()) {
      const action = KEVO_ACTIONS.find((a) => a.name === tool.function.name)!;
      const required = new Set(action.parameters.required ?? []);
      for (const [name, param] of Object.entries(tool.function.parameters.properties)) {
        if (required.has(name)) assert.equal(param.description, action.parameters.properties[name].description);
        else assert.equal(param.description, undefined, `${tool.function.name}.${name}`);
        assert.equal(param.type, action.parameters.properties[name].type);
      }
    }
  });

  it('look-alike siblings ride together', () => {
    const sel = selectKevoTools('set a timer for ten minutes');
    assert.ok(sel.names.includes('timer_set'));
    assert.ok(sel.names.includes('timer_cancel'));
    const sleep = selectKevoTools('sleep timer for 45 minutes');
    assert.ok(sleep.names.includes('set_sleep_timer'));
    assert.ok(sleep.names.includes('cancel_sleep_timer'));
  });

  it('broader selection is a superset path to the full list', () => {
    const q = 'play some Amapiano, then turn shuffle on and set a sleep timer for 45 minutes';
    const broad = selectKevoTools(q, [], KEVO_TOOL_LIMIT_BROAD);
    assert.equal(broad.names.length, KEVO_TOOL_LIMIT_BROAD);
    const narrow = selectKevoTools(q);
    for (const n of narrow.names) assert.ok(broad.names.includes(n), `broad missing ${n}`);
    for (const n of ['music_play', 'music_shuffle', 'set_sleep_timer']) assert.ok(broad.names.includes(n));
    assert.equal(getOpenAITools().length, KEVO_ACTIONS.length);
  });

  it('fallback only on inability or invented tools, not plain answers', () => {
    assert.equal(needsBroaderTools({ text: 'Paris is the capital of France.' }), false);
    assert.equal(needsBroaderTools({ text: "I can't do that." }), true);
    assert.equal(needsBroaderTools({ text: '', tool_calls: [{ name: 'launch_rocket' }] }), true);
    assert.equal(needsBroaderTools({ text: '', tool_calls: [{ name: 'timer_set' }] }), false);
    assert.equal(needsBroaderTools({ text: '' }), true);
    assert.equal(needsBroaderTools({ text: "Can't do that." }), true);
    assert.equal(needsBroaderTools({ text: "I'm not able to open apps." }), true);
    assert.equal(needsBroaderTools({ text: "That's not something I can do." }), true);
    assert.equal(needsBroaderTools({ text: "I don't know how to do that." }), true);
    // False positives must not burn a broader/full generation.
    assert.equal(needsBroaderTools({ text: "I can't believe how warm it is." }), false);
    assert.equal(needsBroaderTools({ text: "I don't have a favourite, but try the blue one." }), false);
    assert.equal(needsBroaderTools({ text: "I can't help but notice how warm it is." }), false);
    assert.equal(needsBroaderTools({ text: 'No tool is needed for that; the answer is four.' }), false);
    assert.equal(needsBroaderTools({ text: "I don't know how to thank you enough." }), false);
    assert.equal(needsBroaderTools({ text: "Sorry, I can't." }), true);
    assert.equal(needsBroaderTools({ text: 'I can\u2019t do that.' }), true);
    // Refusal phrasings a core-only block plausibly produces must retry
    // (two-tier review): can't + any action verb, unable, don't-have
    // data/tool, no-way-to, tool-not-available, bare can't.
    for (const refusal of [
      "I can't check the weather.",
      "Sorry, I can't check that right now.",
      "I'm unable to check the weather.",
      "I don't have real-time weather data.",
      'I have no way to check your battery.',
      "That tool isn't available.",
      "I don't have a weather tool.",
      "I can't.",
      'Cannot check that.',
      "As an offline assistant, I can't tell you the current temperature.",
    ]) {
      assert.equal(needsBroaderTools({ text: refusal }), true, refusal);
    }
    // Plain answers and genuine unknowns must not false-retry.
    for (const answer of [
      "I don't know the current weather.",
      "I don't know.",
      "I can't wait to hear more.",
      'Renewable energy comes from sources that replenish naturally.',
      // #658 review false-retries: affirmative tool-available,
      // non-first-person can't + verb in answer content, and idioms.
      'That tool is available in settings.',
      'The tool is available.',
      "Plants can't make food without light.",
      "Water can't turn into ice above freezing.",
      "You can't check the weather by looking at clouds alone.",
      "She said she can't check the weather, but the forecast is sunny.",
      "I can't tell you how happy I am.",
      "I can't give you enough credit for that.",
      'I have no way to thank you enough.',
    ]) {
      assert.equal(needsBroaderTools({ text: answer }), false, answer);
    }
    // An idiom must not suppress a genuine refusal in the same reply:
    // the idiom clause is stripped and the remainder is tested.
    for (const mixed of [
      "I can't believe it, but I can't check the weather.",
      "I can't wait, though I can't tell you the temperature.",
      "I can't thank you enough, but I don't have weather data.",
      "I can't tell you how happy I am, but I can't check the weather.",
      'I have no way to thank you enough, but I have no way to check the weather.',
    ]) {
      assert.equal(needsBroaderTools({ text: mixed }), true, mixed);
    }
    // The compact prompt instructs the exact canonical refusal, and
    // that sentence is recognised.
    assert.ok(getCompactKevoSystemPrompt().includes("reply exactly: I can't do that."));
    assert.equal(needsBroaderTools({ text: "I can't do that." }), true);
    // The exported core block cannot be mutated by a stray push.
    assert.ok(Object.isFrozen(KEVO_CORE_TOOL_NAMES));
  });

  it('general why/explain questions do not select define_word', () => {
    for (const q of ['Why does ice float on water? Explain it simply.',
      'Why does ice float on water? Explain the molecular structure difference.']) {
      const sel = selectKevoTools(q);
      assert.ok(!sel.names.includes('define_word'),
        `ice query must not select define_word (got ${sel.names.join(',')})`);
    }
    assert.ok(selectKevoTools('what does serendipity mean').names.includes('define_word'));
  });

  it('session tool block is append-only, so disclosed schemas keep their prompt positions', () => {
    // Prefix stability proof: across conversation turns the rendered tool
    // block only ever grows at the end (or resets at the cap, next test),
    // so llama-server's prompt-prefix cache covers every schema disclosed
    // on earlier turns instead of re-prefilling a reshuffled set.
    const session = createKevoToolSession();
    const queries = [
      'What is the capital of France and what is it famous for?',
      'Explain the difference between renewable and non-renewable energy in simple terms.',
      'If Alice is older than Bob, and Charlie is younger than Bob, who is the oldest of the three?',
      'Why does ice float on water? Explain the molecular structure difference.',
    ];
    let previous: string[] = [];
    for (const q of queries) {
      const picked = selectKevoTools(q);
      const sent = stabilizeKevoTools(session, picked);
      // Recall: the sent block is a superset of the per-query selection.
      for (const name of picked.names) assert.ok(sent.names.includes(name), `${q} lost ${name}`);
      // Append-only: previous block is an exact prefix of the new block,
      // unless the cap forced a reset to exactly the current selection.
      const isPrefix = previous.every((name, i) => sent.names[i] === name);
      assert.ok(isPrefix || sent.names.join() === picked.names.join(),
        `${q}: block reshuffled (${previous.join(',')} -> ${sent.names.join(',')})`);
      assert.ok(sent.names.length <= KEVO_TOOL_SESSION_LIMIT, `${q}: ${sent.names.length} tools`);
      assert.deepEqual(sent.tools.map((t) => t.function.name), sent.names, q);
      previous = sent.names;
    }
    // The warm-up (empty query) returns the session block itself, so
    // production warmKevoModel warms the block the next question sends.
    const warm = stabilizeKevoTools(session, selectKevoTools(''));
    assert.deepEqual(warm.names, previous);
  });

  it('session block resets at the cap instead of dropping a selected tool', () => {
    const session = createKevoToolSession();
    // Fill the block near the cap with one broad-but-narrow-enough set,
    // then ask something disjoint: the union would exceed the cap, so the
    // block resets to exactly the new selection (never a truncated union
    // that could drop the tool the request needs).
    const first = stabilizeKevoTools(session, selectKevoTools('play some music and set a sleep timer and a pomodoro'));
    const picked = selectKevoTools('what is the weather and my battery and the bitcoin price and the news');
    const sent = stabilizeKevoTools(session, picked);
    for (const name of picked.names) assert.ok(sent.names.includes(name), `lost ${name}`);
    assert.ok(sent.names.length <= KEVO_TOOL_SESSION_LIMIT);
    if (first.names.length + picked.names.filter((n) => !first.names.includes(n)).length > KEVO_TOOL_SESSION_LIMIT) {
      assert.deepEqual(sent.names, picked.names);
    }
    // Broad retries bypass the session and leave it untouched.
    const before = [...session.names];
    const broad = selectKevoTools('play some music', [], KEVO_TOOL_LIMIT_BROAD);
    assert.equal(stabilizeKevoTools(session, broad), broad);
    assert.deepEqual(session.names, before);
  });

  it('recall holds for one long session across every benchmark trace', () => {
    // Same 73 traces, but folded through a single session like a real
    // listening session: every expected tool must still be in the sent
    // block on its turn (superset, or exact selection after a cap reset).
    const session = createKevoToolSession();
    const misses: string[] = [];
    for (const c of CASES) {
      const query = c.turns.filter((t) => t.role === 'user').pop()?.text ?? '';
      const history = c.turns.slice(0, -1);
      const sent = stabilizeKevoTools(session, selectKevoTools(query, history));
      assert.ok(sent.names.length <= KEVO_TOOL_SESSION_LIMIT, `${c.id}: ${sent.names.length} tools`);
      for (const name of c.expected) {
        if (!sent.names.includes(name)) misses.push(`${c.id} missing ${name} (got ${sent.names.join(',')})`);
      }
    }
    assert.deepEqual(misses, []);
  });

  it('held-out paraphrases keep their tools', () => {
    const heldOut = HELD_OUT_PARAPHRASES;
    // Tool-choice accuracy, the part we control: the expected tool must be
    // in the narrow set (31/31 measured Dec 13, 2026) and usually near the
    // top of the ranking (25/31 in the top 3). Whether the 4B model then
    // picks it is measured on the laptop, not here.
    let top3 = 0;
    for (const [q, name] of heldOut) {
      const sel = selectKevoTools(q);
      assert.ok(sel.names.includes(name), `${q} -> ${name} (got ${sel.names.join(',')})`);
      if (sel.rankedNames.indexOf(name) < 3) top3++;
    }
    assert.ok(top3 >= 24, `expected tool in top 3 for ${top3}/${heldOut.length}`);
  });
  it('intent gate: every benchmark trace and held-out paraphrase stays action tier', () => {
    // Gate recall 100%: a turn that wants a tool must never be sent the
    // core-only conversation block as its only disclosure. (Escalation
    // would recover it, but the gate is not allowed to rely on that for
    // anything the benchmark can see.)
    const misses: string[] = [];
    for (const c of CASES) {
      const query = c.turns.filter((t) => t.role === 'user').pop()?.text ?? '';
      const history = c.turns.slice(0, -1);
      if (kevoIntentTier(query, history) !== 'action') misses.push(`${c.id} (${query})`);
      const sent = kevoTieredTools(createKevoToolSession(), query, history);
      assert.equal(sent.tier, 'action', c.id);
      for (const name of c.expected) {
        assert.ok(sent.names.includes(name), `${c.id} lost ${name} (got ${sent.names.join(',')})`);
      }
    }
    assert.deepEqual(misses, []);
    for (const [q, name] of HELD_OUT_PARAPHRASES) {
      assert.equal(kevoIntentTier(q), 'action', q);
      assert.ok(kevoTieredTools(createKevoToolSession(), q).names.includes(name), q);
    }
    // Action signals the score alone might miss stay action tier:
    // numbers with calculation intent, capability questions, elliptical
    // follow-ups referencing the prior action, tool-domain questions.
    assert.equal(kevoIntentTier('Calculate a 15 percent tip on a 60 dollar restaurant bill step by step.'), 'action');
    assert.equal(kevoIntentTier('What can you do?'), 'action');
    assert.equal(kevoIntentTier('And tomorrow?', [
      { role: 'user', text: 'What is the weather in Haubstadt?' },
      { role: 'assistant', text: 'Sunny.' },
    ]), 'action');
    assert.equal(kevoIntentTier('What did I ask you to remind me about?'), 'action');
    assert.equal(kevoIntentTier('What is 37 + 48?'), 'action');
  });

  it('intent gate: conversational perf cases send the identical core-only block', () => {
    // The report-only perf cases that paid first-disclosure/broad-start
    // prefill for questions needing no tool. Every one must classify
    // conversation tier and send byte-identical tools, turn after turn,
    // without touching the session block.
    const session = createKevoToolSession();
    // Seed the session with an action turn first: conversation turns must
    // neither disclose into it nor be widened by it.
    kevoTieredTools(session, 'set a timer for ten minutes');
    const sessionBefore = [...session.names];
    assert.ok(sessionBefore.length > KEVO_CORE_TOOL_NAMES.length);
    const conversational: [string, { role: string; text: string }[]][] = [
      ['What is the capital of France and what is it famous for?', []],
      ['Explain the difference between renewable and non-renewable energy in simple terms.', []],
      ['If Alice is older than Bob, and Charlie is younger than Bob, who is the oldest of the three?', []],
      ['A farmer has 17 sheep, and all but 9 run away. How many sheep does the farmer have left?', []],
      ['Why does ice float on water? Explain the molecular structure difference.', []],
      // Multi-turn turn 2: asks what was stated earlier; history plus
      // core recall_facts answer it, no music schema disclosure needed.
      ['What kind of music was preferred?', [
        { role: 'user', text: 'Remember that the user preferences are dark theme and jazz music' },
        { role: 'assistant', text: 'Remembered.' },
      ]],
      ['', []], // warm-up warms exactly this block
    ];
    let firstBlock = '';
    for (const [q, history] of conversational) {
      const sent = kevoTieredTools(session, q, history);
      assert.equal(sent.tier, 'conversation', q);
      assert.deepEqual(sent.names, [...KEVO_CORE_TOOL_NAMES], q);
      const block = JSON.stringify(sent.tools);
      if (!firstBlock) firstBlock = block;
      assert.equal(block, firstBlock, `${q}: conversation block not identical across turns`);
      assert.deepEqual(session.names, sessionBefore, `${q}: conversation turn touched the session`);
    }
  });

  it('intent gate: action tier session superset construction is unchanged', () => {
    // Same queries through the old path (select + stabilize) and the
    // tiered path must produce the same sent block and session state.
    const queries = [
      'play some Rhumba',
      'set a timer for ten minutes',
      'what is the weather in Haubstadt and my battery level',
      'add milk to the shopping list',
      'pause the music',
    ];
    const oldSession = createKevoToolSession();
    const newSession = createKevoToolSession();
    for (const q of queries) {
      const oldSent = stabilizeKevoTools(oldSession, selectKevoTools(q));
      const newSent = kevoTieredTools(newSession, q);
      assert.equal(newSent.tier, 'action', q);
      assert.deepEqual(newSent.names, oldSent.names, q);
      assert.deepEqual(newSession.names, oldSession.names, q);
      // Superset of the per-query selection, as before.
      for (const name of selectKevoTools(q).names) assert.ok(newSent.names.includes(name), `${q} lost ${name}`);
    }
  });

  it('intent gate: escalation from conversation tier reaches every tool', () => {
    // A conversation-tier reply that cannot act, stays silent, or names
    // an undisclosed tool must trigger the retry ladder, and the ladder
    // rungs (narrow session superset, broad, full) must between them
    // disclose the whole registry -- nothing becomes unreachable.
    assert.equal(needsBroaderTools({ text: "I can't do that." }), true);
    assert.equal(needsBroaderTools({ text: '' }), true);
    assert.equal(needsBroaderTools({ text: '', tool_calls: [{ name: 'timer_set' }] }), false);
    assert.equal(needsBroaderTools({ text: '', tool_calls: [{ name: 'launch_rocket' }] }), true);
    const q = 'What is the capital of France and what is it famous for?';
    const session = createKevoToolSession();
    const core = kevoTieredTools(session, q);
    assert.equal(core.tier, 'conversation');
    const narrow = stabilizeKevoTools(session, selectKevoTools(q));
    const broad = selectKevoTools(q, [], KEVO_TOOL_LIMIT_BROAD);
    const full = getOpenAITools();
    assert.ok(narrow.names.length >= core.names.length);
    assert.equal(broad.names.length, KEVO_TOOL_LIMIT_BROAD);
    assert.equal(full.length, KEVO_ACTIONS.length);
    for (const name of core.names) assert.ok(full.some((t) => t.function.name === name), name);
  });

  it('intent gate: hostile held-out phrasings stay action with their tool disclosed', () => {
    // Indirect/elliptical phrasings a hostile probe found classified
    // conversation (two-tier review). Each must stay action tier and
    // disclose its tool in the FIRST ladder attempt production sends
    // (narrow for high-match, broad for low-match).
    const hostile: [string, string][] = [
      ['how cold is it outside', 'get_weather'],
      ['how hot is it outside', 'get_weather'],
      ['how warm is it out there', 'get_weather'],
      ['how hot is it out there', 'get_weather'],
      ['come again', 'repeat_last'],
      ['do i need a jacket', 'get_weather'],
      ['how much juice is left', 'battery_status'],
      ['hows the market doing', 'stock_quote'],
      ['Amapiano please', 'music_play'],
      ['some Rhumba', 'music_play'],
      ['silence please', 'music_pause'],
      ['say that again', 'repeat_last'],
      ['what did you just say', 'repeat_last'],
      ['fifteen percent of sixty', 'advanced_calc'],
      ['sixty divided by three', 'advanced_calc'],
      ['half of 84', 'advanced_calc'],
      ['100F in C', 'convert_units'],
      ['whats copied', 'clipboard_read'],
    ];
    for (const [q, name] of hostile) {
      const session = createKevoToolSession();
      const first = kevoTieredTools(session, q);
      assert.equal(first.tier, 'action', q);
      const limits = kevoToolLadder(first);
      const sent = kevoLadderAttemptTools(session, q, [], first, limits, 0);
      assert.ok(sent.names.includes(name), `${q} -> ${name} (got ${sent.names.join(',')})`);
    }
    // Volume words: no volume tool exists in the registry (the
    // deterministic dispatcher owns volume), but the model path must
    // still not be sent the core-only conversation block for them.
    for (const q of ['louder', 'quieter please', 'hush']) {
      assert.equal(kevoIntentTier(q), 'action', q);
    }
    // A bare yes after an offer leans on the prior action.
    assert.equal(kevoIntentTier('yes please', [
      { role: 'user', text: 'set a timer for ten minutes' },
      { role: 'assistant', text: 'Shall I start it?' },
    ]), 'action');
  });

  it('tool ladder: all four ladders send the pinned blocks per attempt', () => {
    const drive = (q: string, answerOnly = false) => {
      const session = createKevoToolSession();
      const first = kevoTieredTools(session, q);
      const limits = kevoToolLadder(first, answerOnly);
      const attempts = limits.map((_, a) => kevoLadderAttemptTools(session, q, [], first, limits, a));
      return { first, limits, attempts };
    };
    // Conversation: core -> narrow -> broad -> full.
    const conv = drive('What is the capital of France and what is it famous for?');
    assert.deepEqual(conv.limits, [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY]);
    assert.deepEqual(conv.attempts[0].names, [...KEVO_CORE_TOOL_NAMES]);
    assert.ok(conv.attempts[1].names.length >= KEVO_CORE_TOOL_NAMES.length);
    assert.equal(conv.attempts[2].names.length, KEVO_TOOL_LIMIT_BROAD);
    assert.equal(conv.attempts[3].names.length, KEVO_ACTIONS.length);
    // High-match action: narrow (the tiered first block) -> broad -> full.
    const high = drive('set a timer for ten minutes');
    assert.equal(high.first.tier, 'action');
    assert.ok(high.first.topScore >= 12, `topScore ${high.first.topScore}`);
    assert.deepEqual(high.limits, [KEVO_TOOL_LIMIT, KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY]);
    assert.deepEqual(high.attempts[0].names, high.first.names);
    assert.equal(high.attempts[1].names.length, KEVO_TOOL_LIMIT_BROAD);
    assert.equal(high.attempts[2].names.length, KEVO_ACTIONS.length);
    // Low-match action: attempt 0 is the BROAD 32-name block, never the
    // near-empty narrow first block (the two-tier review regression:
    // the broad rung was silently skipped).
    for (const q of ['do it', 'calculate that', 'mute it', 'make it 20']) {
      const low = drive(q);
      assert.equal(low.first.tier, 'action', q);
      assert.ok(low.first.topScore < 12, `${q} topScore ${low.first.topScore}`);
      assert.deepEqual(low.limits, [KEVO_TOOL_LIMIT_BROAD, Number.POSITIVE_INFINITY], q);
      assert.equal(low.attempts[0].names.length, KEVO_TOOL_LIMIT_BROAD, q);
      assert.notDeepEqual(low.attempts[0].names, low.first.names, q);
      assert.equal(low.attempts[1].names.length, KEVO_ACTIONS.length, q);
    }
    // Answer-only: single attempt, the tiered first block, no retry.
    const only = drive('What is the capital of France and what is it famous for?', true);
    assert.deepEqual(only.limits, [KEVO_TOOL_LIMIT]);
    assert.equal(only.attempts.length, 1);
    assert.deepEqual(only.attempts[0].names, [...KEVO_CORE_TOOL_NAMES]);
  });

});
