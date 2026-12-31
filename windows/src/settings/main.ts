// Settings window — the place where anything that writes to disk is confirmed.
// Stage 2 covers the Claude Code hooks and the general preferences; API keys and
// integrations land here too in a later stage.

import "../always-forever-sans.css";
import "./settings.css";
import "../workspace/form-ux.css";
import { installFormUx } from "../workspace/form-ux";

installFormUx();
import { Bridge, onEvent, type HookStatus } from "../core/bridge";
import { DEFAULT_SETTINGS, type Settings } from "../core/state";
import { h, clear } from "../views/dom";
import { BROWSER_APPS } from "../core/ai";
import { JARVIS_VOICE_PACK, getSelectedVoiceId, setSelectedVoiceId } from "../workspace/jarvis/voice/jarvis-voice-pack";
import { onlineVoicesAllowed, setOnlineVoicesAllowed } from "../workspace/jarvis/voice/jarvis-speaker";
import { isRealWorkspaceDataOnly, setRealWorkspaceDataOnly } from "../workspace/jarvis/jarvis-executive";
import { PROVIDERS, DEFAULT_TIER_CONFIG, endpointAllowed, type TierConfig } from "../../../shared/domain/ai-tiers";
import { askTier } from "../core/ai-tiers-client";
import { MODEL_CATALOG, assessFit, hubModel, pickBestQuant, planDownload, sortHub } from "../../../shared/domain/model-hub";
import {
  ApprovalBook, StepLedger, assessCompletion, claimVerdict, preflight,
  type Approval, type Observation, type ProposedCall,
} from "../../../shared/domain/open-agent-guard";
import { createMorningRoutine } from "./morning-routine";
import { AI_FEATURES_KEY, aiFeaturesEnabled } from "../workspace/radar-core";

let settings: Settings = { ...DEFAULT_SETTINGS };
let version = "";

const root = document.getElementById("settings-root")!;

async function save() {
  await Bridge.saveSettings(settings);
}

// ── Reusable bits ─────────────────────────────────────────────────────────────

function toggle(on: boolean, onChange: (v: boolean) => void): HTMLElement {
  const el = h("button", { class: on ? "switch on" : "switch", "aria-pressed": on });
  el.addEventListener("click", () => {
    const next = !el.classList.contains("on");
    el.classList.toggle("on", next);
    onChange(next);
  });
  return el;
}

function statusDot(ok: boolean): HTMLElement {
  return h("i", { class: "dot", style: `background:${ok ? "#22c55e" : "#f4505e"}` });
}

function renderDiff(text: string): HTMLElement {
  const box = h("div", { class: "diff" });
  for (const line of text.split("\n")) {
    const cls = line.startsWith("+") ? "add" : line.startsWith("-") ? "del" : "ctx";
    box.append(h("div", { class: cls, text: line }));
  }
  return box;
}

// ── Claude Code section ───────────────────────────────────────────────────────

function claudeSection(status: HookStatus): HTMLElement {
  const body = h("div", { style: "display:flex;flex-direction:column;gap:12px" });
  const section = h(
    "section",
    {},
    h("h2", {}, statusDot(status.installed), h("span", { text: "Claude Code" })),
    body,
  );

  const rebuild = async () => {
    const fresh = await Bridge.hooksStatus();
    if (fresh) Object.assign(status, fresh);
    clear(body);
    draw();
    const head = section.querySelector("h2")!;
    clear(head);
    head.append(statusDot(status.installed), h("span", { text: "Claude Code" }));
  };

  function draw() {
    body.append(
      h("div", {
        class: "hint",
        text: status.installed
          ? "AnF is hooked into your Claude Code sessions. Tool calls, questions and permission requests show up in the island, and you can answer them there."
          : "Install the hooks to see your Claude Code sessions in the island and approve permissions without leaving what you are doing.",
      }),
      h("div", { class: "row" },
        h("label", { text: "settings.json" }),
        h("span", { class: "path", text: status.settingsPath }),
      ),
      h("div", { class: "row" },
        h("label", { text: "Relay" }),
        h("span", { class: "path", text: status.hookPath }),
        statusDot(status.hookReady),
      ),
    );

    if (!status.hookReady) {
      body.append(h("div", {
        class: "notice warn",
        text: "The session relay is not ready. Restart AnF; if it still fails, reinstall the app.",
      }));
    }

    const actions = h("div", { class: "row" });
    const install = h("button", {
      class: "primary",
      text: status.installed ? "Reinstall hooks…" : "Install hooks…",
      onclick: () => showPreview(true),
    });
    // Writing hook commands that point at a relay which isn't there would give
    // every Claude Code session a broken hook and nothing to show for it.
    if (!status.hookReady) {
      install.disabled = true;
      install.title = "The relay isn't installed yet.";
    }
    actions.append(install);
    if (status.installed) {
      actions.append(h("button", {
        class: "danger",
        text: "Uninstall hooks…",
        onclick: () => showPreview(false),
      }));
    }
    body.append(actions);
  }

  async function showPreview(install: boolean) {
    let preview;
    try {
      preview = await Bridge.hooksPreview(install);
    } catch (err) {
      // An unreadable or invalid settings.json stops here rather than being
      // treated as empty and written over.
      clear(body);
      body.append(
        h("div", { class: "notice err", text: String(err).replace(/^Error:\s*/, "") }),
        h("div", { class: "row" }, h("button", {
          text: "Back",
          onclick: () => { clear(body); draw(); },
        })),
      );
      return;
    }
    if (!preview) return;
    clear(body);
    body.append(
      h("div", {
        class: "hint",
        text: install
          ? "This is exactly what will change in your settings.json. Your own hooks are left untouched."
          : "This removes AnF's entries only. Your own hooks are left untouched.",
      }),
      renderDiff(preview.diff),
      h("div", { class: "row" },
        h("span", { class: "path", text: `Backup → ${preview.backup}` }),
      ),
    );
    const confirm = h("button", {
      class: install ? "primary" : "danger",
      text: install ? "Back up and write" : "Back up and remove",
    });
    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      try {
        const backup = await Bridge.hooksApply(install, preview.fingerprint);
        clear(body);
        body.append(h("div", {
          class: "notice ok",
          text: `Done. Previous settings saved as ${backup}. Open a new Claude Code session to pick the hooks up.`,
        }));
        window.setTimeout(() => void rebuild(), 2600);
      } catch (err) {
        confirm.disabled = false;
        body.append(h("div", { class: "notice err", text: `Could not write: ${String(err)}` }));
      }
    });
    body.append(h("div", { class: "row" }, confirm, h("button", {
      text: "Cancel",
      onclick: () => { clear(body); draw(); },
    })));
  }

  draw();
  return section;
}

// ── Claude API section ────────────────────────────────────────────────────────

const MODELS: [string, string][] = [
  ["claude-opus-5", "Claude Opus 5"],
  ["claude-sonnet-5", "Claude Sonnet 5"],
  ["claude-haiku-4-5", "Claude Haiku 4.5"],
];

function apiSection(hasKey: boolean, provider: "claude" | "openai" | "gemini" = "claude"): HTMLElement {
  const keyName = provider === "claude" ? "anthropic-api-key" : `${provider}-api-key`;
  const placeholder = provider === "claude" ? "sk-ant-..." : provider === "openai" ? "sk-..." : "Your Gemini API key";
  const dot = statusDot(hasKey);
  const state = h("span", { class: "hint", text: hasKey ? "Key saved in the Windows Credential Manager." : "No key yet — the chat needs one." });

  const field = h("input", {
    type: "password",
    "aria-label": `${provider} API key`,
    placeholder: hasKey ? "••••••••••••  (stored)" : placeholder,
    style: "flex:1 1 auto;min-width:0",
    autocomplete: "off",
    spellcheck: "false",
  }) as HTMLInputElement;

  const saveBtn = h("button", { class: "primary", text: "Save key" });
  const clearBtn = h("button", { class: "danger", text: "Remove" });
  const feedback = h("div", {});

  async function refresh() {
    const present = (await Bridge.secretPresent(keyName)) ?? false;
    dot.style.background = present ? "#22c55e" : "#f4505e";
    state.textContent = present
      ? "Key saved in the Windows Credential Manager."
      : "No key yet — the chat needs one.";
    field.placeholder = present ? "••••••••••••  (stored)" : placeholder;
    clearBtn.style.display = present ? "" : "none";
  }

  saveBtn.addEventListener("click", async () => {
    const value = field.value.trim();
    if (!value) return;
    clear(feedback);
    try {
      await Bridge.secretSet(keyName, value);
      field.value = "";
      feedback.append(h("div", { class: "notice ok", text: "Saved in Windows Credential Manager." }));
      await refresh();
    } catch (err) {
      feedback.append(h("div", { class: "notice err", text: `Could not save: ${String(err)}` }));
    }
  });

  clearBtn.addEventListener("click", async () => {
    clear(feedback);
    try {
      await Bridge.secretClear(keyName);
      feedback.append(h("div", { class: "notice ok", text: "Key removed." }));
      await refresh();
    } catch (err) {
      feedback.append(h("div", { class: "notice err", text: `Could not remove: ${String(err)}` }));
    }
  });

  const modelKey = provider === "claude" ? "model" : provider === "openai" ? "openaiModel" : "geminiModel";
  const model = h(provider === "claude" ? "select" : "input", { "aria-label": `${BROWSER_APPS[provider].label} model` }) as HTMLSelectElement | HTMLInputElement;
  if (provider === "claude") {
    for (const [id, label] of MODELS) model.append(h("option", { value: id, text: label }));
    if (!MODELS.some(([id]) => id === settings.model)) model.append(h("option", { value: settings.model, text: settings.model }));
  }
  model.value = settings[modelKey];
  model.addEventListener("change", () => {
    settings[modelKey] = model.value.trim() || DEFAULT_SETTINGS[modelKey];
    model.value = settings[modelKey];
    void save();
  });

  clearBtn.style.display = hasKey ? "" : "none";

  return h(
    "section",
    {},
    h("h2", {}, dot, h("span", { text: provider === "openai" ? "OpenAI (ChatGPT models)" : BROWSER_APPS[provider].label })),
    state,
    h("div", { class: "row" }, h("label", { text: "API key" }), field, saveBtn, clearBtn),
    h("div", { class: "row" }, h("label", { text: "Model" }), model),
    feedback,
  );
}

function aiFeaturesSection(): HTMLElement {
  const aiOn = (() => { try { return aiFeaturesEnabled(localStorage.getItem(AI_FEATURES_KEY)); } catch { return true; } })();
  const status = h("span", { class: "hint", text: aiOn ? "On." : "Off — Ask and AI writing help refuse before anything is sent to a model." });
  return h("section", {}, h("h2", { text: "AI features" }),
    h("div", { class: "row" }, h("label", { text: "AI features and AI-generated content" }),
      toggle(aiOn, value => {
        try { localStorage.setItem(AI_FEATURES_KEY, value ? "on" : "off"); } catch { /* toggle still applies this session */ }
        status.textContent = value ? "On." : "Off — Ask and AI writing help refuse before anything is sent to a model; documents, music and notes keep working.";
      }), status));
}

function aiSection(): HTMLElement {
  const mode = h("select", { "aria-label": "Chat connection" },
    h("option", { value: "api", text: "Chat inside AnF" }),
    h("option", { value: "browser", text: "My browser accounts" })) as HTMLSelectElement;
  mode.value = settings.chatMode;
  const provider = h("select", { "aria-label": "AI provider" }) as HTMLSelectElement;
  const hint = h("div", { class: "hint" });
  function refresh() {
    clear(provider);
    if (settings.chatMode === "api") provider.append(h("option", {value:"local",text:"Offline AI — no key or subscription"}));
    for (const [id, app] of Object.entries(BROWSER_APPS)) {
      if (settings.chatMode === "api" && id === "notebook") continue;
      provider.append(h("option", { value: id, text: settings.chatMode === "api" && id === "openai" ? "OpenAI (ChatGPT models)" : app.label }));
    }
    provider.value = settings.chatMode === "api" ? settings.chatProvider : settings.browserProvider;
    hint.textContent = settings.chatMode === "api" && settings.chatProvider === "local"
      ? "The bundled model runs on this computer without internet, API keys, or subscription quotas. It is a small text model; long conversations are shortened to fit memory."
      : settings.chatMode === "api"
      ? "Replies appear in AnF. Add the provider's API key below. API usage is billed separately from website subscriptions. Changing provider or model starts a fresh chat."
      : "Send copies your question and opens your default browser. Paste it and send it there using your existing account. Attach files on the website; replies stay there. Gemini Notebook uses this mode.";
  }
  mode.addEventListener("change", () => { settings.chatMode = mode.value as Settings["chatMode"]; refresh(); void save(); });
  provider.addEventListener("change", () => {
    if (settings.chatMode === "api") settings.chatProvider = provider.value as Settings["chatProvider"];
    else settings.browserProvider = provider.value as Settings["browserProvider"];
    refresh();
    void save();
  });
  const launchers = h("div", { class: "row", style: "flex-wrap:wrap" });
  for (const app of Object.values(BROWSER_APPS)) {
    const button = h("button", { text: `Open ${app.label}` });
    button.addEventListener("click", () => void Bridge.openUrl(app.url));
    launchers.append(button);
  }
  refresh();
  return h("section", {}, h("h2", { text: "AI chat" }),
    h("div", { class: "row" }, h("label", { text: "Connection" }), mode),
    h("div", { class: "row" }, h("label", { text: "Provider" }), provider), hint,
    h("div", {class:"row"},h("label",{text:"Offline fallback"}),toggle(settings.localFallback, value=>{settings.localFallback=value;void save();}),
      h("span",{class:"hint",text:"Use local AI when a cloud key, quota, or connection fails. A fresh local chat begins; the provider is clearly labelled."})),launchers);
}

// ── Integrations section ──────────────────────────────────────────────────────

interface IntegrationDef {
  id: string;
  name: string;
  color: string;
  /** Credential Manager keys, in the order they are shown. */
  fields: { key: string; label: string; placeholder: string; secret: boolean }[];
}

const INTEGRATIONS: IntegrationDef[] = [
  { id: "integration_stripe", name: "Stripe", color: "#0570DE",
    fields: [{ key: "stripe-api-key", label: "Secret key", placeholder: "sk_live_…", secret: true }] },
  { id: "integration_github", name: "GitHub", color: "#F4505E",
    fields: [{ key: "github-token", label: "Token", placeholder: "ghp_…", secret: true }] },
  { id: "integration_vercel", name: "Vercel", color: "#7C5CFF",
    fields: [{ key: "vercel-token", label: "Token", placeholder: "…", secret: true }] },
  { id: "integration_n8n", name: "n8n", color: "#F29B38",
    fields: [
      { key: "n8n-url", label: "Instance URL", placeholder: "https://n8n.example.com", secret: false },
      { key: "n8n-api-key", label: "API key", placeholder: "…", secret: true },
    ] },
  { id: "integration_resend", name: "Resend", color: "#22C55E",
    fields: [{ key: "resend-api-key", label: "API key", placeholder: "re_…", secret: true }] },
  { id: "integration_notion", name: "Notion", color: "#8C8C8C",
    fields: [{ key: "notion-api-key", label: "Integration token", placeholder: "ntn_…", secret: true }] },
  { id: "integration_calcom", name: "Cal.com", color: "#C9956A",
    fields: [{ key: "calcom-api-key", label: "API key", placeholder: "cal_…", secret: true }] },
];

const MAX_ACTIVE = 4;

function integrationsSection(present: Record<string, boolean>): HTMLElement {
  const note = h("div", { class: "hint" });
  const list = h("div", { style: "display:flex;flex-direction:column;gap:14px" });

  function updateNote() {
    const used = settings.activeIntegrations.length;
    note.textContent = `Pick up to ${MAX_ACTIVE} pills to show next to Mochi — ${used}/${MAX_ACTIVE} in use. Keys are stored in the Windows Credential Manager, never on disk.`;
  }

  for (const def of INTEGRATIONS) {
    const active = settings.activeIntegrations.includes(def.id);
    const sw = h("button", { class: active ? "switch on" : "switch" });
    sw.addEventListener("click", () => {
      const on = settings.activeIntegrations.includes(def.id);
      if (on) {
        settings.activeIntegrations = settings.activeIntegrations.filter((x) => x !== def.id);
      } else {
        if (settings.activeIntegrations.length >= MAX_ACTIVE) return;
        settings.activeIntegrations = [...settings.activeIntegrations, def.id];
      }
      sw.classList.toggle("on", !on);
      updateNote();
      void save();
    });

    const rows = h("div", { style: "display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-width:0" });
    for (const field of def.fields) {
      const input = h("input", {
        type: field.secret ? "password" : "text",
        "aria-label": field.label,
        placeholder: present[field.key] ? "••••••••  (stored)" : field.placeholder,
        autocomplete: "off",
        spellcheck: "false",
        style: "flex:1 1 auto;min-width:0",
      }) as HTMLInputElement;
      const saveBtn = h("button", { text: "Save" });
      const dotEl = statusDot(present[field.key] ?? false);
      saveBtn.addEventListener("click", async () => {
        const value = input.value.trim();
        try {
          await Bridge.secretSet(field.key, value);
          present[field.key] = value.length > 0;
          input.value = "";
          input.placeholder = value ? "••••••••  (stored)" : field.placeholder;
          dotEl.style.background = value ? "#22c55e" : "#f4505e";
        } catch {
          dotEl.style.background = "#f5a524";
        }
      });
      rows.append(
        h("div", { class: "row" },
          h("label", { style: "min-width:104px", text: field.label }),
          input, saveBtn, dotEl,
        ),
      );
    }

    list.append(
      h("div", { style: "display:flex;gap:12px;align-items:flex-start" },
        h("div", { style: "display:flex;align-items:center;gap:8px;min-width:132px;padding-top:4px" },
          sw,
          h("i", { class: "dot", style: `background:${def.color}` }),
          h("span", { style: "font-size:12.5px", text: def.name }),
        ),
        rows,
      ),
    );
  }

  updateNote();
  return h("section", {}, h("h2", {}, h("span", { text: "Integrations" })), note, list);
}

// ── General section ───────────────────────────────────────────────────────────

function generalSection(): HTMLElement {
  const volume = h("input", {
    type: "range", min: "0", max: "0.2", step: "0.005",
    value: String(settings.soundVolume),
  }) as HTMLInputElement;
  volume.addEventListener("input", () => {
    settings.soundVolume = Number(volume.value);
    void save();
  });

  const autoClose = h("input", {
    type: "number", "aria-label": "Auto-close seconds", min: "3", max: "120", step: "1",
    value: String(Math.round(settings.autoCloseInterval)),
    style: "width:72px",
  }) as HTMLInputElement;
  autoClose.addEventListener("change", () => {
    settings.autoCloseInterval = Math.max(3, Math.min(120, Number(autoClose.value) || 15));
    autoClose.value = String(settings.autoCloseInterval);
    void save();
  });

  const screen = h("select", { "aria-label": "Island lives on" }) as HTMLSelectElement;
  screen.append(
    h("option", { value: "primary", text: "Main display" }),
    h("option", { value: "cursor", text: "Display under the cursor" }),
  );
  screen.value = settings.screen;
  screen.addEventListener("change", () => {
    settings.screen = screen.value as Settings["screen"];
    void save();
  });

  const hearing = h("select", { "aria-label": "Hearing" }) as HTMLSelectElement;
  hearing.append(
    h("option", { value: "pc", text: "On this PC (recommended)" }),
    h("option", { value: "browser", text: "Browser (old)" }),
  );
  hearing.value = settings.kevoHearing ?? "pc";
  hearing.addEventListener("change", () => {
    settings.kevoHearing = hearing.value as Settings["kevoHearing"];
    void save();
  });

  const modelFolderInput = h("input", {
    type: "text",
    "aria-label": "Model folder",
    value: settings.modelFolder ?? "",
    placeholder: "Default (local-ai/models)",
    style: "flex: 1; min-width: 200px; padding: 4px 8px;",
  }) as HTMLInputElement;
  modelFolderInput.addEventListener("change", () => {
    settings.modelFolder = modelFolderInput.value.trim();
    void save();
  });

  return h(
    "section",
    {},
    h("h2", {}, h("span", { text: "General" })),
    h("div", { class: "row" },
      h("label", { text: "Sound" }),
      toggle(settings.soundEnabled, (v) => { settings.soundEnabled = v; void save(); }),
      volume,
    ),
    h("div", { class: "row" },
      h("label", { text: "Auto-close" }),
      autoClose,
      h("span", { class: "hint", text: "seconds after you leave the island" }),
    ),
    h("div", { class: "row" },
      h("label", { text: "Island lives on" }),
      screen,
    ),
    h("div", { class: "row" },
      h("label", { text: "Hearing" }),
      hearing,
    ),
    h("div", { class: "row" },
      h("label", { text: "Model folder" }),
      modelFolderInput,
      h("span", { class: "hint", text: "Folder for local AI model weights (leave empty for default)" }),
    ),
    h("div", { class: "row" },
      h("label", { text: "Launch at startup" }),
      toggle(settings.autostart, (v) => { settings.autostart = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: "Run Kevo test builds and Kevo's self-test automatically" }),
      toggle(settings.kevoAutoTest, (v) => { settings.kevoAutoTest = v; void save(); }),
    ),
    h("div", { class: "row" },
      h("label", { text: "Kevo voice pack" }),
      (() => {
        const sel = h("select", { "aria-label": "Kevo voice pack" }) as HTMLSelectElement;
        for (const v of JARVIS_VOICE_PACK) {
          sel.append(h("option", { value: v.id, text: v.name }));
        }
        sel.value = settings.kevoVoiceId ?? getSelectedVoiceId();
        sel.addEventListener("change", () => {
          settings.kevoVoiceId = sel.value;
          setSelectedVoiceId(sel.value);
          void save();
        });
        return sel;
      })(),
    ),
    h("div", { class: "row" },
      h("label", { text: "Natural online voices (neural)" }),
      (() => {
        const isOnline = settings.kevoOnlineVoices ?? onlineVoicesAllowed();
        const hint = h("span", {
          class: "hint",
          text: isOnline ? "Active: Neural online voice" : "Active: Native local system voice (offline)",
        });
        const sw = toggle(isOnline, (v) => {
          settings.kevoOnlineVoices = v;
          setOnlineVoicesAllowed(v);
          hint.textContent = v ? "Active: Neural online voice" : "Active: Native local system voice (offline)";
          void save();
        });
        const wrap = h("div", { style: "display:inline-flex;align-items:center;gap:10px" });
        wrap.append(sw, hint);
        return wrap;
      })(),
    ),
    h("div", { class: "row" },
      h("label", { text: "Executive briefing: real workspace data only" }),
      (() => {
        const isReal = settings.kevoRealWorkspaceDataOnly ?? isRealWorkspaceDataOnly();
        const hint = h("span", {
          class: "hint",
          text: isReal ? "Enforced: Zero fabricated business metrics" : "Permissive: All sources",
        });
        const sw = toggle(isReal, (v) => {
          settings.kevoRealWorkspaceDataOnly = v;
          setRealWorkspaceDataOnly(v);
          hint.textContent = v ? "Enforced: Zero fabricated business metrics" : "Permissive: All sources";
          void save();
        });
        const wrap = h("div", { style: "display:inline-flex;align-items:center;gap:10px" });
        wrap.append(sw, hint);
        return wrap;
      })(),
    ),
  );
}


// ── Three-tier AI ─────────────────────────────────────────────────────────────
// Tier 1 local default; Tier 2 optional BYO-key cloud (A private / B public,
// failover never A->B); Tier 3 real Claude profile untouched. Non-secret
// config in localStorage; the key lives only in the OS credential store.
const TIER_KEY = "freellmapi-key";
function loadTierConfig(): TierConfig {
  const base: TierConfig = { ...DEFAULT_TIER_CONFIG, providers: [], acknowledged: { A: false, B: false } };
  try {
    const raw = JSON.parse(localStorage.getItem("ai-tiers") ?? "{}");
    if (typeof raw.cloudEnabled === "boolean") base.cloudEnabled = raw.cloudEnabled;
    if (typeof raw.endpoint === "string" && endpointAllowed(raw.endpoint)) base.endpoint = raw.endpoint;
    if (Array.isArray(raw.providers)) base.providers = [...new Set<string>(raw.providers.filter((x: unknown): x is string => typeof x === "string"))];
    if (raw.acknowledged) base.acknowledged = { A: raw.acknowledged.A === true, B: raw.acknowledged.B === true };
  } catch { /* defaults */ }
  return base;
}
function tiersSection(hasKey: boolean): HTMLElement {
  const cfg = loadTierConfig();
  const persist = () => { localStorage.setItem("ai-tiers", JSON.stringify(cfg)); void Bridge.aiTierConfigSet(JSON.stringify(cfg)).catch(() => {}); };
  const body = h("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const status = h("p", { class: "hint" });
  const refresh = () => {
    status.textContent = cfg.cloudEnabled
      ? `Cloud tier on (${cfg.endpoint}). Private requests: Tier A only. Local answers whenever cloud is unavailable.`
      : "Local-only mode. Kevo answers on this computer, offline, no key needed.";
  };
  const enable = toggle(cfg.cloudEnabled, (v) => { cfg.cloudEnabled = v; persist(); refresh(); });
  const endpoint = h("input", { value: cfg.endpoint, "aria-label": "FreeLLMAPI endpoint", style: "flex:1 1 auto;min-width:0" }) as HTMLInputElement;
  endpoint.addEventListener("change", () => {
    if (!endpointAllowed(endpoint.value.trim())) { endpoint.value = cfg.endpoint; status.textContent = "Endpoint must be loopback http (127.0.0.1), no credentials."; return; }
    cfg.endpoint = endpoint.value.trim(); cfg.acknowledged = { A: false, B: false }; persist(); refresh(); status.textContent = "Endpoint changed — privacy acknowledgement reset. Re-tick to use cloud.";
  });
  body.append(
    h("p", { class: "hint", text: "Tier 1 local Kevo is the default and always works offline. Tier 2 is an optional bring-your-own-key local FreeLLMAPI endpoint. Tier 3, your real Claude profile, is untouched. Pin each provider in FreeLLMAPI: its Default/auto chain can fail over across providers, so never put Tier A and Tier B in one chain. AnF checks the server's X-Routed-Via header and discards any answer routed to a different provider than requested (private answers also need that proof). Note: cloud routing is wired and testable here; using it for chat answers is the next slice." }),
    h("div", { class: "row" }, h("label", { text: "Cloud tier" }), enable),
    h("div", { class: "row" }, h("label", { text: "Endpoint" }), endpoint),
    status,
  );
  for (const tier of ["A", "B"] as const) {
    body.append(h("h3", { text: tier === "A" ? "Tier A — private-ok" : "Tier B — public only" }));
    for (const p of PROVIDERS.filter((x) => x.tier === tier)) {
      const box = h("input", { type: "checkbox", "aria-label": `Use ${p.label}` }) as HTMLInputElement;
      box.checked = cfg.providers.includes(p.id);
      box.addEventListener("change", () => {
        cfg.providers = box.checked ? [...cfg.providers, p.id] : cfg.providers.filter((id) => id !== p.id);
        persist();
      });
      body.append(h("div", { class: "row" }, box,
        h("span", {}, h("strong", { text: p.label }), h("span", { class: "hint", text: ` — ${p.privacyLabel}` }))));
    }
    const ack = h("input", { type: "checkbox", "aria-label": `Acknowledge Tier ${tier} privacy` }) as HTMLInputElement;
    ack.checked = cfg.acknowledged[tier];
    ack.addEventListener("change", () => { cfg.acknowledged[tier] = ack.checked; persist(); });
    body.append(h("div", { class: "row" }, ack,
      h("span", { class: "hint", text: `I understand the Tier ${tier} privacy labels above. Cloud stays off for this tier until ticked.` })));
  }
  const keyField = h("input", { type: "password", "aria-label": "Cloud key", placeholder: hasKey ? "••••••••••••  (stored)" : "Your FreeLLMAPI key", autocomplete: "off", spellcheck: "false", style: "flex:1 1 auto;min-width:0" }) as HTMLInputElement;
  const saveKey = h("button", { class: "primary", text: "Save key" });
  const clearKey = h("button", { class: "danger", text: "Remove key" });
  saveKey.addEventListener("click", async () => {
    const v = keyField.value.trim(); if (!v) return;
    try { await Bridge.secretSet(TIER_KEY, v); keyField.value = "";
      status.textContent = "Key saved in the OS credential store. It is never bundled, synced or logged.";
    } catch { status.textContent = "Could not save the key in the OS credential store."; }
  });
  clearKey.addEventListener("click", async () => { try { await Bridge.secretClear(TIER_KEY); status.textContent = "Key removed. Local-only mode still works."; } catch { status.textContent = "Could not remove the key."; } });
  body.append(h("div", { class: "row" }, h("label", { text: "Cloud key" }), keyField, saveKey, clearKey));
  const testBtn = h("button", { text: "Test cloud tier" });
  testBtn.addEventListener("click", async () => {
    status.textContent = "Testing…";
    const r = await askTier({ prompt: "Reply with the single word: ready", sensitivity: "public", preferCloud: true },
      cfg, async () => "local fallback");
    status.textContent = r.tier === "local" ? `Answered locally. ${r.note ?? ""}` : `Cloud tier answered via ${r.servedBy} (Tier ${r.tier}).`;
  });
  body.append(h("div", { class: "row" }, testBtn));
  refresh();
  return h("section", {}, h("h2", { text: "Three-tier AI" }), body);
}


// ── Open local brain + caged hands ───────────────────────────────────────────
// Adopted Dec 27 from studying NVIDIA's Cascade-3 open model and NOCA
// computer-use research (patterns only, original code): an honest fit check
// for the model, its benchmark claim labelled with provenance, and the five
// deterministic guard controls walked end to end on a synthetic screen.
// Nothing is downloaded, no model is called, no real click happens here.
function openAgentSection(): HTMLElement {
  const body = h("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const out = h("pre", { class: "hint open-agent-output", style: "white-space:pre-wrap;overflow-wrap:anywhere" });
  const lines: string[] = [];
  const say = (line: string) => { lines.push(line); out.textContent = lines.join("\n"); };

  const model = hubModel("nemotron-cascade-3-30b-a3b")!;
  const ram = h("input", { type: "number", value: "8.3", min: "1", step: "0.1", "aria-label": "Machine RAM in GB", style: "width:90px" }) as HTMLInputElement;
  const quant = h("select", { "aria-label": "Cascade-3 quant" },
    ...model.quants.map((q) => h("option", { value: q.id, text: q.label }))) as HTMLSelectElement;
  quant.value = "NVFP4-community";
  const fitBtn = h("button", { text: "Check fit on this machine" });
  fitBtn.addEventListener("click", () => {
    const ramGb = Number(ram.value);
    if (!Number.isFinite(ramGb) || ramGb <= 0) { say("Type this machine's RAM in GB first."); return; }
    const fit = assessFit(model, quant.value, { ramGb, integratedGpu: true });
    say(`Fit: ${fit.status.toUpperCase()} — ${fit.reason} Download would be about ${fit.estimate.downloadGb} GB; AnF downloads nothing here.`);
    say(claimVerdict({
      model: model.label, benchmark: "Terminal Bench 2.1", score: 85.3,
      measuredBy: "vendor", harness: "mini-swe-agent 2.4.6 / Claude Code 2.1.332 (card does not say which produced this score)",
      comparator: "Claude Opus 5", comparatorScore: 84.6, comparatorInSourceTable: false,
    }).plain);
    say("Serving it yourself means a loopback-only endpoint (127.0.0.1) you configure; the vendor recipe uses --trust-remote-code, which runs model-repo code — only with a revision you have pinned and reviewed.");
  });

  // Guard walk: observe -> propose -> approve exact -> dispatch -> outcome
  // -> evidence -> completion, on a synthetic screen. Every refusal is real
  // guard code refusing, not scripted text.
  let version = 0;
  let observation: Observation | null = null;
  let call: ProposedCall | null = null;
  let approval: Approval | null = null;
  let ledger = new StepLedger();
  let approvals = new ApprovalBook();
  let stepId = "";
  const requirements = [{ id: "clicked", label: "Save button clicked on the observed screen", eligibleKinds: ["observation"] }];
  const evidence: { id: string; requirementId: string; kind: string; ref: string }[] = [];

  const observeBtn = h("button", { text: "1 · Observe screen" });
  observeBtn.addEventListener("click", () => {
    version += 1;
    observation = { id: "screen", version, stateHash: `state-${version}`, capturedAtMs: Date.now() };
    say(`Observed screen v${version}. Any action must name this exact observation.`);
  });
  const proposeBtn = h("button", { text: "2 · Propose click" });
  proposeBtn.addEventListener("click", () => {
    if (!observation) { say("Observe first — there is no screen to act on."); return; }
    call = { tool: "click", args: { target: "Save button" }, observationId: observation.id,
      observationVersion: observation.version, observationStateHash: observation.stateHash };
    const pf = preflight(call, observation, Date.now());
    say(pf.ok ? `Proposed: click "Save button" bound to observation v${observation.version}.` : `Refused: ${pf.reason}`);
  });
  const approveBtn = h("button", { text: "3 · Approve exact call" });
  approveBtn.addEventListener("click", () => {
    if (!call) { say("Propose a call first."); return; }
    approval = approvals.issue(call, Date.now());
    say("Approved that exact call only — single-use, expires in 2 minutes, dies if the screen changes.");
  });
  const tamperBtn = h("button", { text: "Try changing the click after approval" });
  tamperBtn.addEventListener("click", () => {
    if (!call || !approval) { say("Approve a call first, then try to change it."); return; }
    const changed = { ...call, args: { target: "Delete button" } };
    const spent = approvals.spend(approval, changed, Date.now(), observation ?? undefined);
    say(spent.ok ? "ERROR: changed call was accepted." : `Refused as designed: ${spent.reason}`);
  });
  const dispatchBtn = h("button", { text: "4 · Dispatch approved call" });
  dispatchBtn.addEventListener("click", () => {
    if (!call || !approval || !observation) { say("Observe, propose and approve first."); return; }
    const pf = preflight(call, observation, Date.now());
    if (!pf.ok) { say(`Refused: ${pf.reason}`); return; }
    const logged = ledger.log(call, Date.now());
    if (!logged.ok) { say(`Refused: ${logged.reason}`); return; }
    const spent = approvals.spend(approval, call, Date.now(), observation);
    if (!spent.ok) { ledger.fail(logged.step.id, spent.reason); say(`Refused: ${spent.reason}`); return; }
    approval = spent.approval;
    stepId = logged.step.id;
    ledger.dispatch(stepId);
    say(`Dispatched ${stepId} (logged before dispatch). Now confirm it, or simulate a dropped connection.`);
  });
  const dropBtn = h("button", { text: "Simulate dropped connection" });
  dropBtn.addEventListener("click", () => {
    const r = ledger.markUncertain(stepId, "connection dropped after dispatch");
    say(r.ok
      ? `${stepId} is UNCERTAIN. It will not be replayed — re-observe and reconcile what actually happened.`
      : `Refused: ${r.reason}`);
  });
  const reconcileBtn = h("button", { text: "5 · Re-observe and reconcile" });
  reconcileBtn.addEventListener("click", () => {
    version += 1;
    observation = { id: "screen", version, stateHash: `state-${version}`, capturedAtMs: Date.now() };
    const r = ledger.reconcile(stepId, true, `fresh observation v${version} shows the saved state`);
    if (r.ok) {
      evidence.push({ id: `ev-${version}`, requirementId: "clicked", kind: "observation", ref: `screen v${version}` });
      say(`Reconciled: the click had landed (fresh observation v${version}). Evidence recorded.`);
    } else say(`Refused: ${r.reason}`);
  });
  const confirmBtn = h("button", { text: "Confirm it landed" });
  confirmBtn.addEventListener("click", () => {
    const r = ledger.confirm(stepId, "target acknowledged");
    if (r.ok && observation) {
      evidence.push({ id: `ev-${observation.version}`, requirementId: "clicked", kind: "observation", ref: `screen v${observation.version}` });
      say(`Confirmed ${stepId}; evidence recorded from observation v${observation.version}.`);
    } else say(`Refused: ${r.ok ? "no observation" : r.reason}`);
  });
  const completeBtn = h("button", { text: "6 · Assess completion" });
  completeBtn.addEventListener("click", () => {
    const r = assessCompletion(requirements, evidence, ledger);
    say(r.ok ? `Complete: ${r.summary}` : `Not complete: ${r.reason}`);
  });
  const resetBtn = h("button", { text: "Reset walk" });
  resetBtn.addEventListener("click", () => {
    observation = null; call = null; approval = null; ledger = new StepLedger(); approvals = new ApprovalBook();
    stepId = ""; evidence.length = 0; lines.length = 0; out.textContent = "";
    say("Reset. Credentials never enter this walk — only reference names would.");
  });

  body.append(
    h("p", { class: "hint", text: "Cascade-3 is an open coding model, not an agent, and the official checkpoint needs about 63 GB — the fit check below refuses honestly instead of repeating \u201cruns on a laptop\u201d. The guard walk is the five controls a computer-use agent must obey, enforced in code outside the model: credentials by reference only, actions bound to the observed screen, exact single-use approvals, reconcile instead of replay, and completion only on evidence. The open computer-agent research this pattern comes from is experimental, needs Docker and disposable VMs, bundles no model, and its published benchmarks ran closed cloud models — it is not a free local Skydive. Synthetic screen; nothing here clicks, downloads or calls a model." }),
    h("div", { class: "row" }, h("label", { text: "RAM (GB)" }), ram, quant, fitBtn),
    h("div", { class: "row", style: "flex-wrap:wrap" }, observeBtn, proposeBtn, approveBtn, tamperBtn),
    h("div", { class: "row", style: "flex-wrap:wrap" }, dispatchBtn, confirmBtn, dropBtn),
    h("div", { class: "row", style: "flex-wrap:wrap" }, reconcileBtn, completeBtn, resetBtn),
    out,
  );
  return h("section", { class: "open-agent-section" }, h("h2", { text: "Open local brain + caged hands" }), body);
}

// ── Local model catalogue ─────────────────────────────────────────────────────
// The catalogue's job is honest refusal: every model is assessed against the
// RAM the user picks, blocked models say why in plain words, and the plan
// check runs the real planDownload refusal. Nothing downloads from here.
function modelHubSection(): HTMLElement {
  const body = h("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const list = h("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const receipt = h("p", { class: "hint", "aria-live": "polite" });
  const ram = h("select", { "aria-label": "Machine RAM in GB" }) as HTMLSelectElement;
  for (const gb of [8, 16, 32, 64]) {
    const opt = h("option", { value: String(gb), text: `${gb} GB RAM` }) as HTMLOptionElement;
    if (gb === 8) opt.selected = true;
    ram.append(opt);
  }
  const render = () => {
    const hw = { ramGb: Number(ram.value), integratedGpu: true };
    clear(list);
    for (const model of sortHub(MODEL_CATALOG, hw, { ssdOffloadEngram: true })) {
      const offload = { ssdOffloadEngram: model.quants.some((q) => q.engramGb) };
      const best = pickBestQuant(model, hw, offload);
      const smallest = model.quants.reduce((a, b) => (a.mainGb <= b.mainGb ? a : b));
      const verdict = best
        ? `${best.status === "fits" ? "Fits" : "Tight/marginal"} — ${best.reason}`
        : `Blocked on this machine — ${assessFit(model, smallest.id, hw, offload).reason}`;
      const check = h("button", { text: "Check download plan" });
      check.addEventListener("click", () => {
        const plan = planDownload(model, (best ? model.quants.find((q) => best.reason.includes(q.label)) ?? smallest : smallest).id,
          hw, { ...offload, userConfirmed: true });
        receipt.textContent = plan.ok
          ? `${model.label}: plan allowed, ${plan.downloadGb} GB download (estimate). Planning only — nothing was downloaded.${plan.warning ? ` Warning: ${plan.warning}` : ""}`
          : `${model.label}: refused. ${plan.reason} Nothing was downloaded.`;
      });
      list.append(h("div", { class: "row" },
        h("span", {}, h("strong", { text: model.label }),
          h("span", { class: "hint", text: ` — ${model.note} ${verdict}` })), check));
    }
  };
  ram.addEventListener("change", render);
  body.append(
    h("p", { class: "hint", text: "Local models assessed against your RAM (estimates, engram on SSD where the model has one). A blocked model is refused in code, not just labelled — there is no override. This catalogue plans and refuses; it does not download." }),
    h("div", { class: "row" }, h("label", { text: "Machine" }), ram),
    list, receipt,
  );
  render();
  return h("section", {}, h("h2", { text: "Local model catalogue" }), body);
}

// ── Feedback and tip jar ──────────────────────────────────────────────────────

function feedbackSection(): HTMLElement {
  // External pages open in the system browser via open_url, like the other links here.
  const link = (href: string, text: string) => {
    const a = h("a", { class: "btn small", href, text });
    a.addEventListener("click", (e) => { e.preventDefault(); void Bridge.openUrl(href); });
    return a;
  };
  const section = h("section", {});
  section.append(
    h("h2", { text: "Feedback & support" }),
    h("p", { class: "hint", text: "AnF is free and ad-free. Report an issue or suggest a feature — voluntary tips welcome, nothing is locked." }),
    h("div", { class: "row" },
      link("https://github.com/mwalikokelvo/AnF/issues/new?template=bug_report.md", "Report a bug"),
      link("https://github.com/mwalikokelvo/AnF/issues/new?template=feature_request.md", "Suggest a feature"),
    ),
    h("p", { class: "hint", text: "No GitHub? Email alwaysnforeverapps@gmail.com." }),
    h("div", { class: "row" },
      link("mailto:alwaysnforeverapps@gmail.com?subject=AnF%20feedback", "Email us"),
      link("https://ko-fi.com/alwaysnforever1", "Buy me a coffee on Ko-fi"),
    ),
  );
  return section;
}

// ── Boot ──────────────────────────────────────────────────────────────────────

async function main() {
  const boot = await Bridge.boot();
  if (boot) {
    settings = { ...settings, ...boot.settings };
    version = boot.version;
  }
  const status = (await Bridge.hooksStatus()) ?? {
    installed: false, settingsPath: "", hookPath: "", hookReady: false,
  };

  const hasKey = (await Bridge.secretPresent("anthropic-api-key")) ?? false;
  const hasOpenAI = (await Bridge.secretPresent("openai-api-key")) ?? false;
  const hasGemini = (await Bridge.secretPresent("gemini-api-key")) ?? false;
  const hasTierKey = (await Bridge.secretPresent("freellmapi-key")) ?? false;

  const keys = [
    "stripe-api-key", "github-token", "vercel-token",
    "n8n-url", "n8n-api-key", "resend-api-key", "notion-api-key", "calcom-api-key",
  ];
  const present: Record<string, boolean> = {};
  for (const k of keys) present[k] = (await Bridge.secretPresent(k)) ?? false;

  clear(root);
  root.append(
    h("h1", {}, h("span", { text: "AnF" }), h("span", { class: "version", text: version })),
    h("section", {}, h("h2", {text:"Key-free workspace"}), h("p", {class:"hint",text:"Start here: saved projects, local chat, scanned PDFs, source excerpts, Word drafts, and previewed file actions. No API key required."}), (()=>{ const b=h("button",{text:"Open workspace"}); b.addEventListener("click",()=>void Bridge.openWorkspaceWindow()); return b; })()),
    generalSection(),
    aiFeaturesSection(),
    h("section", {}, createMorningRoutine()),
    h("details", location.hash === "#advanced" ? { open: true } : {},h("summary",{text:"Advanced · optional AI accounts, integrations, and coding hooks"}),
      h("p",{class:"hint",text:"These optional connections are independent of the key-free workspace. Cloud services keep their own charges and limits."}),
      aiSection(),tiersSection(hasTierKey),openAgentSection(),modelHubSection(),apiSection(hasKey),apiSection(hasOpenAI,"openai"),apiSection(hasGemini,"gemini"),integrationsSection(present),claudeSection(status)),
    feedbackSection(),
    h("div", {
      class: "hint",
      text: "No telemetry and no analytics. Network requests go to the services you configure yourself, plus AnF's automatic update check to GitHub on launch and every 6 hours, and built-in lookups (weather, lyrics, music) when you use those features.",
    }),
  );

  void onEvent<Settings>("settings-changed", (s) => {
    settings = { ...settings, ...s };
  });
  void Bridge.log("settings ready");
}

void main();
