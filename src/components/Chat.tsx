import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertTriangle,
  Backpack,
  BookOpen,
  CalendarDays,
  Clock,
  Info,
  Send,
  Sparkles,
} from "lucide-react";
import type { AiStatus, ChatMessage, Settings, Snapshot } from "../../shared/types";
import { Markdown } from "./Markdown";
import { SourceBadge } from "./Dashboard";

interface ChatProps {
  snapshot: Snapshot;
  settings: Settings;
  ai: AiStatus | null;
  messages: ChatMessage[];
  loading: boolean;
  onSend: (question: string) => void;
}

const SUGGESTIONS: Array<{ text: string; icon: typeof Clock }> = [
  { text: "À quelle heure je pars ?", icon: Clock },
  { text: "Quel cahier prendre ?", icon: Backpack },
  { text: "Qu'est-ce qui change ?", icon: AlertTriangle },
  { text: "Mes devoirs pour bientôt", icon: BookOpen },
  { text: "Mon emploi du temps de demain", icon: CalendarDays },
];

export function Chat({ snapshot, ai, messages, loading, onSend }: ChatProps) {
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function submit() {
    const question = input.trim();
    if (!question || loading) return;
    onSend(question);
    setInput("");
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.focus();
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  function handleInput(value: string) {
    setInput(value);
    const el = inputRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${Math.min(132, el.scrollHeight)}px`;
    }
  }

  return (
    <div className="page chat-page">
      <header className="page-head chat-page-head">
        <div>
          <span className="eyebrow">Ton copilote</span>
          <h1>Une question ? Cap répond.</h1>
          <p>Il connaît ton emploi du temps, tes devoirs et les changements détectés dans Pronote.</p>
        </div>
      </header>

      <section className="card chat-card" aria-label="Conversation avec le copilote">
        <div className="chat-head">
          <div className="card-title">
            <span className="icon-tile icon-tile-coral"><Sparkles size={19} /></span>
            <div>
              <h2>Copilote Cap</h2>
              <p>
                {ai?.configured
                  ? `IA en ligne · ${ai.provider} · ${ai.model}`
                  : "Mode local · règles intégrées, sans IA en ligne"}
              </p>
            </div>
          </div>
          <span className={`pill ${ai?.configured ? "pill-green" : "pill-sand"}`}>
            <span className={`status-dot ${ai?.configured ? "ok" : "local"}`} />
            {ai?.configured ? "IA active" : "Mode local"}
          </span>
        </div>

        <div className="chat-scroll" aria-live="polite">
          {messages.length === 0 && !loading && (
            <div className="chat-welcome">
              <span className="chat-welcome-icon"><Sparkles size={26} /></span>
              <strong>Salut ! Moi, c'est Cap.</strong>
              <p>Demande-moi à quelle heure partir, quel cahier prendre ou ce qui change dans ta journée.</p>
            </div>
          )}

          {messages.map((message, index) =>
            message.role === "user" ? (
              <div className="msg msg-user" key={index}>
                <div className="msg-bubble">{message.content}</div>
                <span className="msg-avatar msg-avatar-user" aria-hidden="true">
                  {snapshot.user.name.slice(0, 1).toUpperCase()}
                </span>
              </div>
            ) : (
              <div className="msg msg-assistant" key={index}>
                <span className="msg-avatar msg-avatar-bot" aria-hidden="true"><Sparkles size={16} /></span>
                <div className="msg-body">
                  <div className="msg-bubble">
                    <Markdown text={message.content} />
                  </div>
                  {(message.source || message.warning) && (
                    <div className="msg-meta">
                      <SourceBadge source={message.source} />
                      {message.warning && (
                        <span className="msg-warning"><Info size={13} /> {message.warning}</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}

          {loading && (
            <div className="msg msg-assistant">
              <span className="msg-avatar msg-avatar-bot" aria-hidden="true"><Sparkles size={16} /></span>
              <div className="msg-bubble msg-typing" aria-label="Le copilote écrit">
                <span /><span /><span />
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="chat-suggestions" aria-label="Questions rapides">
          {SUGGESTIONS.map(({ text, icon: Icon }) => (
            <button
              key={text}
              type="button"
              className="suggestion-chip"
              onClick={() => onSend(text)}
              disabled={loading}
            >
              <Icon size={14} /> {text}
            </button>
          ))}
        </div>

        <form className="chat-form" onSubmit={handleSubmit}>
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(event) => handleInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Pose ta question à Cap…"
            aria-label="Ta question au copilote"
            maxLength={1200}
            disabled={loading}
          />
          <button type="submit" className="send-btn" disabled={loading || !input.trim()} aria-label="Envoyer la question">
            <Send size={19} />
          </button>
        </form>
        <p className="chat-footnote">
          <Info size={13} /> Cap s'appuie sur tes données Pronote. Les cahiers sont des suggestions ; vérifie toujours auprès de tes professeurs.
        </p>
      </section>
    </div>
  );
}
