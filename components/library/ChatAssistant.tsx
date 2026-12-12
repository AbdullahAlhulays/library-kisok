"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import LibraryRobot from "./LibraryRobot";
import BookDetails from "./BookDetails";
import type { Book } from "@/lib/types";
const ChatBox = dynamic(() => import("@/components/ChatBox"), {
  loading: () => <p className="assistant-loading">Opening the library assistant…</p>,
});
export default function ChatAssistant() {
  const [open, setOpen] = useState(false),
    [visited, setVisited] = useState(false);
  const [selected, setSelected] = useState<Book | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return (
    <div className="library-assistant">
      {visited && (
        <dialog
          ref={dialog}
          id="library-assistant"
          className="assistant-panel"
          aria-label="Library assistant"
          onCancel={close}
          onClick={(event) => {
            if (event.target === dialog.current) {
              const rect = dialog.current.getBoundingClientRect();
              if (
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom
              )
                close();
            }
          }}
        >
          <div className="assistant-standing-robot">
            <LibraryRobot standing />
          </div>
          <header>
            <strong>Your library assistant</strong>
            <button className="assistant-close" aria-label="Close library assistant" onClick={close}>
              Close
            </button>
          </header>
          <ChatBox
            onSelectBook={(book) => {
              setOpen(false);
              setSelected(book);
            }}
          />
        </dialog>
      )}
      <button
        ref={trigger}
        className="assistant-toggle"
        aria-label="Ask the library"
        aria-expanded={open}
        aria-controls="library-assistant"
        onClick={() => {
          setVisited(true);
          if (open) close();
          else setOpen(true);
        }}
      >
        <span>Ask Folio</span>
        <LibraryRobot />
      </button>
      {selected && (
        <BookDetails
          key={selected.id}
          initialBook={selected}
          onClose={() => {
            setSelected(null);
            setOpen(true);
          }}
        />
      )}
    </div>
  );
}
