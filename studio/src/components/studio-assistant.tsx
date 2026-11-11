"use client";

import { useMemo, useState } from "react";
import { AssistantRuntimeProvider, ComposerPrimitive, MessagePrimitive, ThreadPrimitive } from "@assistant-ui/react";
import { AssistantChatTransport, useChatRuntime } from "@assistant-ui/ai-sdk";
import { ArrowUp, ChatCircleDots, Key } from "@phosphor-icons/react";

const KEY_NAME = "tam-openai-api-key";

export function StudioAssistant({ variant = "page" }: { variant?: "page" | "panel" }) {
  const [apiKey, setApiKey] = useState(() => typeof window === "undefined" ? "" : localStorage.getItem(KEY_NAME) || "");
  const transport = useMemo(
    () => new AssistantChatTransport({ api: "/api/chat", headers: { "x-tam-openai-key": apiKey } }),
    [apiKey],
  );
  const runtime = useChatRuntime({ transport, isSendDisabled: !apiKey });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <section className={`panel flex min-h-0 flex-col overflow-hidden ${variant === "page" ? "min-h-[520px] flex-1" : "h-full"}`}>
        <div className={variant === "page" ? "panel-header" : "sr-only"}>
          <div className="flex items-center gap-2">
            <ChatCircleDots className="size-4 text-accent" weight="duotone" />
            <div>
              <h1 className="text-label-14">Studio assistant</h1>
              <p className="text-copy-12 text-muted">Your key stays in this browser and survives sessions. Dataset rows are not sent.</p>
            </div>
          </div>
          <span className="rounded-md bg-accent-soft px-2 py-1 text-label-12-mono text-accent">BYOK</span>
        </div>
        {!apiKey ? <KeyForm onSave={setApiKey} /> : null}
        <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
          <ThreadPrimitive.Viewport className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
            <ThreadPrimitive.Empty>
              <div className="mx-auto flex max-w-md flex-col items-center py-10 text-center">
                <ChatCircleDots className="size-8 text-accent" weight="duotone" />
                <h2 className="mt-4 text-heading-20">Ask about this workspace</h2>
                <p className="mt-2 text-copy-13 text-muted">Get help with supported data formats, local training, and generated clients.</p>
              </div>
            </ThreadPrimitive.Empty>
            <ThreadPrimitive.Messages components={{ UserMessage, AssistantMessage }} />
          </ThreadPrimitive.Viewport>
          <div className="border-t border-border p-3">
            <ComposerPrimitive.Root className="flex items-end gap-2 rounded-lg border border-border bg-surface p-2 focus-within:border-accent">
              <ComposerPrimitive.Input className="min-h-10 flex-1 resize-none bg-transparent px-2 py-1.5 text-copy-13 outline-none placeholder:text-subtle" placeholder={apiKey ? "Ask tam Studio..." : "Add an API key to start a chat"} disabled={!apiKey} />
              <ComposerPrimitive.Send className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-white transition-colors hover:bg-accent-hover disabled:opacity-45" aria-label="Send message"><ArrowUp className="size-4" weight="bold" /></ComposerPrimitive.Send>
            </ComposerPrimitive.Root>
          </div>
        </ThreadPrimitive.Root>
      </section>
    </AssistantRuntimeProvider>
  );
}

function KeyForm({ onSave }: { onSave: (value: string) => void }) {
  return <div className="m-4 flex items-start gap-3 rounded-lg border border-border bg-surface-raised p-4"><Key className="mt-0.5 size-4 shrink-0 text-accent" /><div className="min-w-0 flex-1"><label className="text-label-13" htmlFor="assistant-api-key">OpenAI API key</label><p className="mt-1 text-copy-12 text-muted">Stored only in this browser. It is sent to OpenAI only when you send a message.</p><input id="assistant-api-key" type="password" autoComplete="off" className="field mt-3 font-mono" placeholder="sk-..." onChange={(event) => { const value = event.target.value.trim(); onSave(value); if (value) localStorage.setItem(KEY_NAME, value); else localStorage.removeItem(KEY_NAME); }} /></div></div>;
}

function UserMessage() { return <MessagePrimitive.Root className="mb-4 ml-auto max-w-[82%] rounded-lg bg-accent px-3 py-2 text-copy-13 text-white"><MessagePrimitive.Content /></MessagePrimitive.Root>; }
function AssistantMessage() { return <MessagePrimitive.Root className="mb-4 max-w-[82%] rounded-lg border border-border bg-surface px-3 py-2 text-copy-13 text-foreground"><MessagePrimitive.Content /><div className="mt-2 text-copy-12 text-danger"><MessagePrimitive.Error /></div></MessagePrimitive.Root>; }
