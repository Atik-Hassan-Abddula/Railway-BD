"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { ApiClientError, apiClient } from "@/lib/api-client";
import {
  CHAT_CLIENT_HISTORY_MESSAGES,
  CHAT_MAX_MESSAGE_LENGTH,
  SENSITIVE_CHAT_DATA_MESSAGE,
  containsSensitiveChatData,
  trimChatHistory,
  type ChatMessage,
  type ChatRole,
} from "@/lib/chat";
import { cn } from "@/lib/cn";
import { CloseIcon, TrainIcon } from "@/components/ui/icons";

interface UiMessage {
  id: number;
  role: ChatRole;
  content: string;
}

interface ChatReply {
  reply: string;
}

const SUGGESTIONS: Array<{ text: string; lang?: "bn" }> = [
  { text: "ট্রেনের সময়সূচি কীভাবে দেখব?", lang: "bn" },
  { text: "টিকিট কীভাবে বুক করব?", lang: "bn" },
  { text: "How can I check train availability?" },
  { text: "How can I find ticket fares?" },
];

const WELCOME_EN =
  "Hello! I'm the RailWay BD assistant. I can help with train searches, tickets, fares and journey planning. I can't see live schedules, seats or bookings in chat.";
const WELCOME_BN =
  "হ্যালো! আমি RailWay BD সহায়ক। ট্রেন খোঁজা, টিকিট, ভাড়া ও যাত্রা পরিকল্পনায় সাহায্য করতে পারি। চ্যাটে আমি লাইভ সময়সূচি, সিট বা বুকিং দেখতে পারি না।";

function friendlyError(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429) {
      return "The free Gemini quota is busy right now. Please wait and retry. / একটু পর আবার চেষ্টা করুন।";
    }
    if (error.status === 400) {
      return error.message.includes("personal details")
        ? error.message
        : "The message could not be sent. Please rephrase it and retry.";
    }
    if (error.status === 413 || error.status === 422) {
      return "That message is too long or invalid. Please shorten it and retry.";
    }
    if (error.status === 503) {
      return "The assistant is unavailable right now. Please retry in a moment.";
    }
    if (error.status === 0) {
      return "Could not reach the assistant. Check your connection and retry.";
    }
    return error.message;
  }

  return "Could not reach the assistant. Please check your connection and retry.";
}

function AssistantAvatar() {
  return (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/25">
      <TrainIcon className="h-4 w-4" />
    </span>
  );
}

function MessageBubble({ message }: { message: UiMessage }) {
  const isUser = message.role === "user";

  return (
    <div className={cn("flex gap-2.5", isUser && "justify-end")}>
      {!isUser ? <AssistantAvatar /> : null}
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-6",
          isUser
            ? "rounded-tr-md bg-blue-600 text-white"
            : "rounded-tl-md border border-white/10 bg-slate-800 text-slate-100",
        )}
      >
        {message.content}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5" role="status" aria-label="Assistant is typing">
      <AssistantAvatar />
      <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-white/10 bg-slate-800 px-3.5 py-3">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            aria-hidden="true"
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 motion-reduce:animate-none"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

function ChatIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.9 9.9 0 0 1-3.2-.6L3 21l1.7-5.1a8.2 8.2 0 0 1-1-4.4 8.4 8.4 0 0 1 8.4-8.4h.9a8.4 8.4 0 0 1 8 8.4Z" />
      <path d="M8 11h.01M12 11h.01M16 11h.01" />
    </svg>
  );
}

function SendIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7Z" />
    </svg>
  );
}

export function ChatWidget() {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedHistory, setFailedHistory] = useState<ChatMessage[] | null>(null);

  const nextIdRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const previouslyOpenRef = useRef(false);

  function nextId() {
    nextIdRef.current += 1;
    return nextIdRef.current;
  }

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  // Return focus to the launcher when the panel closes.
  useEffect(() => {
    if (previouslyOpenRef.current && !open) launcherRef.current?.focus();
    previouslyOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // Avoid forcing the mobile keyboard open; desktop users can type at once.
    if (window.matchMedia("(max-width: 639px)").matches) return;
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, sending, error, open]);

  function resetInputHeight() {
    if (inputRef.current) inputRef.current.style.height = "auto";
  }

  async function requestReply(history: ChatMessage[]) {
    setSending(true);
    setError(null);

    try {
      const result = await apiClient.post<ChatReply>("/api/v1/chat", {
        messages: trimChatHistory(history, CHAT_CLIENT_HISTORY_MESSAGES),
      });

      setMessages((current) => [
        ...current,
        { id: nextId(), role: "assistant", content: result.data.reply },
      ]);
      setFailedHistory(null);
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 400) {
        // Drop blocked personal data so it cannot poison later turns.
        setMessages((current) =>
          current.filter((message) => !containsSensitiveChatData(message.content)),
        );
        setFailedHistory(null);
      } else {
        setFailedHistory(history);
      }
      setError(friendlyError(caught));
    } finally {
      setSending(false);
    }
  }

  async function sendText(raw: string) {
    const text = raw.trim();
    if (!text || sending) return;

    if (containsSensitiveChatData(text)) {
      setError(SENSITIVE_CHAT_DATA_MESSAGE);
      setFailedHistory(null);
      return;
    }

    const history: ChatMessage[] = [
      ...messages.map(({ role, content }) => ({ role, content })),
      { role: "user", content: text },
    ];

    setMessages((current) => [
      ...current,
      { id: nextId(), role: "user", content: text },
    ]);
    setInput("");
    resetInputHeight();
    await requestReply(history);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendText(input);
  }

  function handleInputChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setInput(event.target.value);
    const element = event.target;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 112)}px`;
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter inserts a newline. Ignore IME composition
    // (important for Bangla input methods).
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void sendText(input);
    }
  }

  function handleRetry() {
    if (!failedHistory || sending) return;
    void requestReply(failedHistory);
  }

  return (
    <>
      {open ? (
        <section
          id={panelId}
          role="dialog"
          aria-label="RailWay BD assistant"
          className="fixed inset-x-3 bottom-3 z-50 flex h-[min(82dvh,36rem)] flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl shadow-black/50 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[min(40rem,calc(100dvh-3rem))] sm:w-[25rem]"
        >
          <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-slate-950/80 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-500/25">
                <TrainIcon className="h-5 w-5" />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-950 bg-emerald-400"
                />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  RailWay BD Assistant
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  Bangla &amp; English · Railway travel support
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close RailWay BD assistant"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </header>

          <div
            ref={scrollRef}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-busy={sending}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {messages.length === 0 && !sending && !error ? (
              <div className="space-y-4">
                <div className="flex gap-2.5">
                  <AssistantAvatar />
                  <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-white/10 bg-slate-800 px-3.5 py-3 text-sm leading-6 text-slate-100">
                    <p>{WELCOME_EN}</p>
                    <p lang="bn" className="mt-2 text-slate-300">
                      {WELCOME_BN}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="px-1 text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Try asking
                  </p>
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion.text}
                      type="button"
                      lang={suggestion.lang}
                      onClick={() => void sendText(suggestion.text)}
                      className="w-full rounded-xl border border-white/10 bg-slate-950/40 px-3 py-2 text-left text-[13px] leading-5 text-slate-300 transition-colors hover:border-blue-400/30 hover:bg-blue-500/10 hover:text-blue-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                    >
                      {suggestion.text}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {sending ? <TypingIndicator /> : null}

            {error ? (
              <div
                role="alert"
                className="ml-9 rounded-2xl rounded-tl-md border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-sm leading-6 text-red-200"
              >
                <p>{error}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {failedHistory ? (
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="rounded-lg bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-200 ring-1 ring-inset ring-red-500/30 transition-colors hover:bg-red-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                    >
                      Retry
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setFailedHistory(null);
                    }}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-red-200/80 transition-colors hover:bg-red-500/10 hover:text-red-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-white/10 bg-slate-950/60 p-3"
          >
            <div className="flex items-end gap-2 rounded-xl border border-white/10 bg-slate-900 px-3 py-2 transition focus-within:border-blue-500/60 focus-within:ring-2 focus-within:ring-blue-500/20">
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={CHAT_MAX_MESSAGE_LENGTH}
                placeholder="Ask about trains, tickets or fares…"
                aria-label="Message the RailWay BD assistant"
                className="max-h-28 min-h-6 flex-1 resize-none bg-transparent py-1 text-sm leading-6 text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || sending}
                aria-label="Send message"
                className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SendIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] leading-4 text-slate-500">
              AI assistant · no live booking data · don&apos;t share personal details
            </p>
          </form>
        </section>
      ) : (
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open RailWay BD assistant"
          aria-haspopup="dialog"
          aria-expanded={false}
          className="fixed bottom-4 right-4 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-xl shadow-blue-950/40 ring-1 ring-white/20 transition-colors hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 sm:bottom-6 sm:right-6"
        >
          <ChatIcon className="h-6 w-6" />
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-slate-950 bg-emerald-400"
          />
        </button>
      )}
    </>
  );
}
