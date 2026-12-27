"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; text: string };

const GREETING: Msg = {
  role: "assistant",
  text: "Hello, welcome to FUT Homes. Ask me about rooms, prices, inspection, payment, requesting a room that is not listed, roommate matching or IT rooms.",
};

// Linkify URLs in replies without a markdown library.
function renderText(text: string) {
  return text.split(/(https?:\/\/[^\s]+|fut-homes\.name\.ng[^\s]*)/g).map((part, i) =>
    /^(https?:\/\/|fut-homes\.name\.ng)/.test(part) ? (
      <a
        key={i}
        href={part.startsWith("http") ? part : `https://www.${part}`}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium underline"
      >
        {part}
      </a>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, open]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    const next = [...messages, { role: "user" as const, text }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = await res.json();
      setMessages([...next, { role: "assistant", text: data.reply ?? "Please message us on WhatsApp: https://wa.me/2349133615232" }]);
    } catch {
      setMessages([...next, { role: "assistant", text: "Network problem. Please message us on WhatsApp: https://wa.me/2349133615232" }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close chat" : "Chat with FUT Homes"}
        className="fixed right-4 bottom-4 z-50 flex h-14 w-14 items-center justify-center rounded-full border-2 border-ink bg-brand-700 text-white shadow-lg"
      >
        {open ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>
        )}
      </button>

      {open && (
        <div className="fixed right-4 bottom-20 z-50 flex h-[min(520px,70dvh)] w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border-2 border-ink bg-white shadow-xl">
          <div className="bg-brand-700 px-4 py-3 text-white">
            <p className="font-extrabold">FUT Homes assistant</p>
            <p className="text-xs opacity-90">Ask about rooms, prices and inspection</p>
          </div>
          <div ref={scrollRef} className="flex flex-1 flex-col gap-2 overflow-y-auto bg-[#F3EEFF] p-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.role === "user" ? "self-end bg-brand-700 text-white" : "self-start border border-neutral-200 bg-white"
                }`}
              >
                {renderText(m.text)}
              </div>
            ))}
            {busy && <div className="self-start rounded-2xl border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-500">Typing…</div>}
          </div>
          <div className="flex gap-2 border-t border-neutral-200 p-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Ask about a room…"
              className="h-11 flex-1 rounded-full border border-neutral-300 px-4 text-base outline-none"
            />
            <button
              type="button"
              onClick={send}
              disabled={busy}
              className="h-11 rounded-full bg-brand-700 px-4 font-bold text-white disabled:opacity-60"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}
