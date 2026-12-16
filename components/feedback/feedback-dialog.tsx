"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, LoaderCircle, Send, X } from "lucide-react";
import { sendFeedbackAction, type FeedbackKind } from "@/app/actions/feedback";

const MAX_LENGTH = 4000;

const CONTENT: Record<
  FeedbackKind,
  {
    eyebrow: string;
    title: string;
    intro: string;
    topicLabel: string;
    topics: Array<{ value: string; label: string }>;
    placeholder: string;
    submit: string;
  }
> = {
  suggestion: {
    eyebrow: "Rozwijamy FORMĘ razem",
    title: "Zaproponuj zmianę",
    intro:
      "Masz pomysł, co dodać albo poprawić? Opisz go poniżej. Wiadomość trafi bezpośrednio do zespołu FORMA razem z nazwą Twojego klubu i roli, żebyśmy wiedzieli, kogo dotyczy.",
    topicLabel: "Czego dotyczy propozycja?",
    topics: [
      { value: "feature", label: "Nowa funkcja" },
      { value: "improvement", label: "Ulepszenie istniejącej funkcji" },
      { value: "design", label: "Wygląd i wygoda" },
      { value: "other", label: "Inne" },
    ],
    placeholder: "Np. „Chciałbym widzieć frekwencję zawodnika z całego sezonu na jednym wykresie, bo…”",
    submit: "Wyślij propozycję",
  },
  contact: {
    eyebrow: "Kontakt z zespołem FORMA",
    title: "Formularz kontaktowy",
    intro:
      "Napisz do nas w sprawie konta, danych, współpracy albo czegokolwiek innego. Odpowiemy na adres e-mail, którym logujesz się do FORMY.",
    topicLabel: "Temat",
    topics: [
      { value: "question", label: "Pytanie" },
      { value: "account", label: "Konto i dostęp" },
      { value: "data", label: "Dane i RODO" },
      { value: "cooperation", label: "Współpraca" },
      { value: "other", label: "Inne" },
    ],
    placeholder: "Opisz, w czym możemy pomóc…",
    submit: "Wyślij wiadomość",
  },
};

/** Okno z formularzem wysyłanym mailem do zespołu FORMA (propozycje i kontakt). */
export function FeedbackDialog({ kind, onClose }: { kind: FeedbackKind; onClose: () => void }) {
  const content = CONTENT[kind];
  const titleId = useId();
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("kind", kind);
    data.set("pageUrl", window.location.pathname);
    setResult(null);
    startTransition(async () => {
      const response = await sendFeedbackAction(data);
      setResult(response);
      if (response.success) setText("");
    });
  }

  const sent = result?.success === true;

  return (
    createPortal(<div
      data-panel-modal
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-background/80 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="step-in my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overscroll-contain overflow-y-auto rounded-2xl border-2 border-foreground bg-card p-4 shadow-[5px_5px_0_0_var(--foreground)] sm:max-h-[calc(100dvh-2rem)] sm:p-6"
      >
        <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-3 flex items-start justify-between gap-3 bg-card px-4 pb-2 pt-4 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase text-primary">{content.eyebrow}</p>
            <h2 id={titleId} className="font-heading text-2xl uppercase sm:text-3xl">{content.title}</h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Zamknij"
            className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-foreground/10 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>

        {sent ? (
          <div className="space-y-4 py-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-primary" />
            <p className="text-sm">{result.message}</p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setResult(null)}
                className="h-10 rounded-xl border-2 border-foreground/20 px-4 text-xs font-bold uppercase hover:bg-muted"
              >
                Napisz kolejną
              </button>
              <button
                type="button"
                onClick={onClose}
                className="h-10 rounded-xl border-2 border-foreground bg-primary px-4 text-xs font-bold uppercase text-primary-foreground"
              >
                Zamknij
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p className="text-sm leading-relaxed text-muted-foreground">{content.intro}</p>

            <label className="block text-xs font-bold uppercase text-muted-foreground">
              {content.topicLabel}
              <select
                name="topic"
                defaultValue={content.topics[0].value}
                className="mt-1 h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm font-normal normal-case text-foreground"
              >
                {content.topics.map((topic) => (
                  <option key={topic.value} value={topic.value}>{topic.label}</option>
                ))}
              </select>
            </label>

            {kind === "contact" && (
              <label className="block text-xs font-bold uppercase text-muted-foreground">
                Tytuł wiadomości (opcjonalnie)
                <input
                  name="subject"
                  maxLength={150}
                  placeholder="Krótko, czego dotyczy wiadomość"
                  className="mt-1 h-11 w-full rounded-xl border-2 border-foreground/20 bg-background px-3 text-sm font-normal normal-case text-foreground"
                />
              </label>
            )}

            <label className="block text-xs font-bold uppercase text-muted-foreground">
              {kind === "suggestion" ? "Twoja propozycja" : "Wiadomość"}
              <textarea
                ref={textareaRef}
                name="message"
                required
                minLength={10}
                maxLength={MAX_LENGTH}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={content.placeholder}
                className="mt-1 min-h-36 w-full rounded-xl border-2 border-foreground/20 bg-background p-3 text-sm font-normal normal-case text-foreground"
              />
            </label>
            <p className="text-right font-mono text-[10px] text-muted-foreground">
              {text.length}/{MAX_LENGTH}
            </p>

            {result && !result.success && (
              <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{result.message}</p>
            )}

            <button
              type="submit"
              disabled={isPending || text.trim().length < 10}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary font-heading text-xs font-black uppercase text-primary-foreground disabled:opacity-50"
            >
              {isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
              {isPending ? "Wysyłanie..." : content.submit}
            </button>
          </form>
        )}
      </div>
    </div>, document.body)
  );
}
