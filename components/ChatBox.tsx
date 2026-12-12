"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import BookCard from "./BookCard";
import type { Book, Product } from "@/lib/types";

type Message = { role: "user" | "assistant"; text: string; books?: Book[]; products?: Product[] };

function AnswerText({ message }: { message: Message }) {
  const arabic = /[\u0600-\u06ff]/.test(message.text);
  if (!arabic || message.role === "user")
    return (
      <p dir="auto" lang={arabic ? "ar" : "en"}>
        {message.text}
      </p>
    );
  // Isolate Latin catalog names, shelf codes and prices in RTL sentences.
  return (
    <div dir="rtl" lang="ar" className="arabic-answer">
      {message.text.split("\n").map((line, index) => (
        <p key={index}>
          {line.split(" · ").map((part, i) => (
            <span key={i}>
              {i > 0 && " · "}
              <bdi>{part}</bdi>
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

// Three book spines form the library's own mark and waiting animation.
function LibraryMark({ animated = false }: { animated?: boolean }) {
  return (
    <span className={`library-mark${animated ? " is-thinking" : ""}`} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export default function ChatBox({ onSelectBook }: { onSelectBook?: (book: Book) => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const history = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const hasConversation = messages.length > 0;

  useEffect(() => {
    const thread = history.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
    if (!busy) composer.current?.focus({ preventScroll: true });
  }, [messages, busy]);

  async function send(body: Record<string, unknown>, label?: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    if (label) setMessages((previous) => [...previous, { role: "user", text: label }]);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (body.reset || data.ended) {
        setMessages([]);
        setInput("");
      } else {
        setMessages((previous) => {
          const books: Book[] = data.books ?? [];
          const repeatedBook =
            books.length === 1 &&
            previous.some((message) => message.books?.some((book) => book.id === books[0].id));
          // Refresh existing cards with current catalog data without adding
          // another copy of the card for selection or a single-book follow-up.
          const latestBooks = new Map(books.map((book) => [book.id, book]));
          const refreshed = previous.map((message) =>
            message.books?.length
              ? { ...message, books: message.books.map((book) => latestBooks.get(book.id) ?? book) }
              : message,
          );
          return [
            ...refreshed,
            {
              role: "assistant",
              text: data.answer,
              products: data.products,
              books: body.selectedBookId !== undefined || repeatedBook ? [] : books,
            },
          ];
        });
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to send your question.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function submit() {
    const message = input.trim();
    if (!message || inFlight.current) return;
    void send({ message }, message);
    setInput("");
  }

  return (
    <section
      className={`chat-space${hasConversation ? " has-conversation" : ""}`}
      aria-label="Library conversation"
    >
      {hasConversation && (
        <div className="chat-toolbar">
          <button className="new-chat" disabled={busy} onClick={() => void send({ reset: true })}>
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M10 4v12M4 10h12" />
            </svg>
            New chat
          </button>
        </div>
      )}
      {!hasConversation && (
        <div className="chat-welcome">
          <LibraryMark />
          <h2>A good book starts here.</h2>
          <small>
            Books & stationery · العربية والإنجليزية
            <br />
            Please keep personal details out of chat.
          </small>
        </div>
      )}

      {hasConversation && (
        <div
          className="conversation-history"
          ref={history}
          role="log"
          aria-label="Messages"
          aria-live="polite"
          aria-busy={busy}
          tabIndex={0}
        >
          {messages.map((message, index) => (
            <div key={index} className={`chat-message ${message.role}`}>
              {message.role === "assistant" && (
                <div className="assistant-mark">
                  <LibraryMark />
                </div>
              )}
              <div className="message-content">
                <span className="sr-only">{message.role === "user" ? "You: " : "Library: "}</span>
                <AnswerText message={message} />
                {message.products
                  ?.filter((p) => p.stock > 0)
                  .map((p) => (
                    <Link
                      className="chat-product"
                      key={p.id}
                      href={`/checkout/${p.id}?type=purchase&item=product`}
                    >
                      {/[\u0600-\u06ff]/.test(message.text) ? (
                        <span lang="ar" dir="rtl">
                          شراء <bdi>{p.name}</bdi> · <bdi>{p.price} SAR</bdi> ←
                        </span>
                      ) : (
                        <>
                          Buy {p.name} · {p.price} SAR →
                        </>
                      )}
                    </Link>
                  ))}
                {!!message.books?.length && (
                  <div className="book-grid">
                    {message.books.map((book, bookIndex) => (
                      <BookCard
                        key={book.id}
                        book={book}
                        index={message.books!.length > 1 ? bookIndex : undefined}
                        disabled={busy}
                        onSelect={() => {
                          onSelectBook?.(book);
                          void send({ selectedBookId: book.id }, `I'd like ${book.title}.`);
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="thinking-state" role="status">
              <LibraryMark animated />
              <span className="sr-only">Searching the library. Please wait.</span>
            </div>
          )}
        </div>
      )}

      <div className="composer-area">
        {error && (
          <p role="alert" className="chat-error">
            {error}
          </p>
        )}
        <form
          className="chat-composer"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label className="sr-only" htmlFor="question">
            Your library question
          </label>
          <textarea
            id="question"
            dir="auto"
            ref={composer}
            rows={2}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            maxLength={500}
            placeholder="Ask the library…"
            autoComplete="off"
            readOnly={busy}
          />
          <button className="send-button" disabled={busy || !input.trim()} type="submit">
            Send
          </button>
        </form>
        {!hasConversation && (
          <div className="starter-prompts">
            <button
              onClick={() =>
                void send({ message: "Find books about programming" }, "Find books about programming")
              }
              disabled={busy}
            >
              Find a book
            </button>
            <button
              onClick={() =>
                void send({ message: "Show stationery under 10 SAR" }, "Show stationery under 10 SAR")
              }
              disabled={busy}
            >
              Find supplies
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
