// Chat view — DOM port of PromptView / ChatBubble / TypingDotsView from
// IslandViewContent.swift.

import { h, svg, clear } from "./dom";
import { ICONS } from "./icons";
import { Bridge, type ChatContext } from "../core/bridge";
import { Sound } from "../core/sound";
import { State, type ChatMessage } from "../core/state";
import type { ViewHost } from "./views";
import { BROWSER_APPS, AI_LABELS, chatIdentity, prepareBrowserPrompt, trimChatHistory } from "../core/ai";
import { ATTACHMENT_ACCEPT, DOCUMENT_ATTACHMENT_RE, attachmentTravelLabel } from '../core/attachments';
import { IntakeQueue, parseDocument, savedForNativeReader, NATIVE_READER_EXTS, documentExt } from '../../../shared/domain/document-intake';
import {paginatedResponse} from '../workspace/response-pages';

let nextId = 1;

function bubble(message: ChatMessage): HTMLElement {
  if (message.role === "user") {
    return h(
      "div",
      { class: "chat-row user" },
      h("div", { class: "bubble", text: message.content }),
    );
  }
  return h("div", { class: "chat-row" }, h("div", { class: "reply" },paginatedResponse(message.content)));
}

function typingDots(): HTMLElement {
  return h(
    "div",
    { class: "chat-row" },
    h("div", { class: "typing" }, h("i"), h("i"), h("i")),
  );
}

/** The coloured chip showing what the question is about (a dropped file). */
function contextChip(label: string): HTMLElement {
  const chip = h("div", { class: "chip" }, h("i", { class: "chip-dot" }), h("span", { text: label }));
  requestAnimationFrame(() => chip.classList.add("settled"));
  return chip;
}

export function buildPrompt(onHeightChange: () => void): ViewHost {
  const chipRow = h("div", { class: "chip-row" });
  const log = h("div", { class: "chat-log" });
  const input = h("textarea", {
    rows: 2,
    class: "chat-input",
    placeholder: "Ask me anything…",
    spellcheck: "false",
    'aria-label':'Your question',
  }) as HTMLTextAreaElement;
  const send = h("button", { class: "send-btn", title: "Send", "aria-label": "Send" }, svg(ICONS.arrowUp, 11));
  const chooseFile = h("input", { type: "file", multiple: "true", accept: ATTACHMENT_ACCEPT, "aria-label": "Choose book, document, archive, audio or image attachments" }) as HTMLInputElement;
  chooseFile.style.display = "none";
  const attach = h("button", { class: "attach-btn", title: "Attach a file", "aria-label": "Attach a file" }, "＋");
  const bar = h("div", { class: "chat-bar" }, input, attach, send, chooseFile);
  const consent=h('div',{class:'attachment-consent',role:'alert'});consent.hidden=true;
  const receipts=h('div',{class:'attachment-receipts','aria-live':'polite'});

  const el = h(
    "div",
    { class: "view" },
    h("div", { class: "card wash chat-card" }, h("div", { class: "chat-body" }, chipRow, receipts, log, consent, bar)),
  );
  (el.querySelector(".card") as HTMLElement).style.setProperty("--wash", "rgba(99,102,241,0.5)");

  let sending = false;
  let renderedCount = -1;
  let renderedLastId = -1;

  async function submit(approved='') {
    const query = input.value.trim();
    if (!query || sending) return;
    const selected=State.droppedFile;
    const permissionKey=chatIdentity(State.settings)+'|'+selected?.path+'|'+query;
    if(selected && DOCUMENT_ATTACHMENT_RE.test(selected.name) && State.settings.chatMode==='api' && State.settings.chatProvider!=='local' && approved!==permissionKey){
      const travel=attachmentTravelLabel(selected.name,selected.size);
      consent.hidden=false;consent.replaceChildren(h('span',{text:`Send ${travel} from ${selected.name} to ${AI_LABELS[State.settings.chatProvider]}?`}),h('button',{text:'Send',onclick:()=>void submit(permissionKey)}),h('button',{text:'Keep local',onclick:()=>{consent.hidden=true;}}));onHeightChange();return;
    }
    consent.hidden=true;
    input.value = "";
    sending = true;
    const identity = chatIdentity(State.settings);
    Sound.play("send");

    State.chatHistory.push({ id: nextId++, role: "user", content: query });
    trimChatHistory(State.chatHistory);
    State.stateOverride = "thinking";
    State.notify();
    onHeightChange();

    const file = State.droppedFile;
    const context: ChatContext | null = file ? { kind: "file", name: file.name, path: file.path } : null;

    try {
      if (State.settings.chatMode === "browser") {
        const app = BROWSER_APPS[State.settings.browserProvider];
        const copied = await prepareBrowserPrompt(query);
        await Bridge.openUrl(app.url);
        if (identity !== chatIdentity(State.settings)) return;
        State.chatHistory.push({ id: nextId++, role: "assistant", content: copied
          ? `Question copied. Paste it into ${app.label} in your browser and send it there.${file ? " Attach the file there as well." : ""} Replies stay in your browser account.`
          : `Open ${app.label} in your browser. Copy your question above and paste it there.${file ? " Attach the file there as well." : ""} Replies stay in your browser account.` });
        State.stateOverride = null;
        return;
      }
      const reply = await Bridge.chatSend(query, context);
      if (context?.kind === "file") State.droppedFile = null;
      if (identity !== chatIdentity(State.settings)) return;
      State.chatHistory.push({ id: nextId++, role: "assistant", content: reply.notice ? `${reply.notice}\n\n${reply.text}` : reply.text });
      State.stateOverride = null;
      Sound.play("finish");
    } catch (err) {
      if (identity !== chatIdentity(State.settings)) return;
      State.chatHistory.pop(); // Retry remains a first turn, including its attachment.
      input.value = query;
      State.stateOverride = null;
      State.noteMessage = String(err).replace(/^Error:\s*/, "");
      State.view = "note";
      Sound.play("error");
    } finally {
      sending = false;
      trimChatHistory(State.chatHistory);
      State.notify();
      onHeightChange();
      input.focus();
    }
  }

  send.addEventListener("click", () => void submit());
  attach.addEventListener("click", () => chooseFile.click());
  // Attachments queue one by one: parsed locally for a truthful receipt,
  // copied into the inbox, last successful one becomes the chat context.
  // One bad file never blocks the rest; cancel/retry/dedupe included.
  const attachFiles=new Map<number,File>();
  const attachQueue:IntakeQueue=new IntakeQueue(async(item)=>{
    const file=attachFiles.get(item.id);
    if(!file)throw new Error('That file is no longer available. Choose it again.');
    if(file.size>200*1024*1024)throw new Error('Choose attachments under 200 MB.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    try{
      return await parseDocument(file.name,bytes,label=>{item.progress=label;renderReceipts();});
    }catch(err){
      if((NATIVE_READER_EXTS as readonly string[]).includes(documentExt(file.name))){
        return savedForNativeReader(file.name,bytes);
      }
      throw err;
    }
  },renderReceipts,()=>new Set(attachQueue.items.filter(i=>i.state==='done'&&i.hash).map(i=>i.hash!)),
  async(_doc,item)=>{
    const file=attachFiles.get(item.id)!;
    const saved=await Bridge.ingestBytes(await file.arrayBuffer(),file.name);
    State.droppedFile={name:saved.name,path:saved.path,size:saved.size};
    State.notify();
    return async()=>{
      if(State.droppedFile?.path===saved.path){State.droppedFile=null;State.notify();}
    };
  });
  function renderReceipts(){
    receipts.replaceChildren(...attachQueue.items.map(item=>{
      const buttons:HTMLElement[]=[];
      if(item.state==='queued'||item.state==='reading'){
        buttons.push(h('button',{type:'button',text:'Cancel',onclick:()=>attachQueue.cancel(item.id)}));
      }
      if(item.state==='error'||item.state==='cancelled'){
        buttons.push(h('button',{type:'button',text:'Retry',onclick:()=>attachQueue.retry(item.id)}));
      }
      return h('div',{class:'attachment-receipt'},
        h('span',{text:(item.doc?.title??item.name)+' — '+item.progress}),...buttons);
    }));
    onHeightChange();
  }
  chooseFile.addEventListener("change", () => {
    const chosen = Array.from(chooseFile.files ?? []);
    chooseFile.value = "";
    if (!chosen.length) return;
    attachQueue.add(chosen.map(f=>f.name),
      items=>items.forEach((item,i)=>attachFiles.set(item.id,chosen[i])));
  });
  input.addEventListener("keydown", (e) => {
    if ((e as KeyboardEvent).key === "Enter" && !(e as KeyboardEvent).shiftKey && !(e as KeyboardEvent).isComposing) {
      e.preventDefault();
      void submit();
    }
    e.stopPropagation(); // Escape closes the island, not the chat
  });

  return {
    el,
    sync() {
      const file = State.droppedFile;
      const wantChip = file?.name ?? "";
      if (chipRow.dataset.label !== wantChip) {
        chipRow.dataset.label = wantChip;
        clear(chipRow);
        if (wantChip) chipRow.append(contextChip(wantChip));
      }

      const thinking = State.stateOverride === "thinking";
      const count = State.chatHistory.length + (thinking ? 0.5 : 0);
      const lastId = State.chatHistory.at(-1)?.id ?? -1;
      if (count !== renderedCount || lastId !== renderedLastId) {
        renderedCount = count;
        renderedLastId = lastId;
        clear(log);
        for (const m of State.chatHistory) log.append(bubble(m));
        if (thinking) log.append(typingDots());
        log.scrollTop = log.scrollHeight;
      }

      const provider = State.settings.chatMode === "browser" ? State.settings.browserProvider : State.settings.chatProvider;
      input.placeholder = State.settings.chatMode === "browser" ? `Copy question & open ${AI_LABELS[provider]}…`
        : State.chatHistory.length === 0 ? `Ask ${AI_LABELS[provider]}…` : "Continue…";

      const sendLabel = State.settings.chatMode === "browser" ? "Copy question and open browser" : "Send";
      send.title = sendLabel;
      send.setAttribute("aria-label", sendLabel);

      input.disabled = sending;
    },
    focus() {
      input.focus();
      input.select();
    },
  };
}
