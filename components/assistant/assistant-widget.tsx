"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  MessageCircle,
  MoreVertical,
  Send,
  Lightbulb,
  Sparkles,
  X,
} from "lucide-react";
import {
  confirmAssistantAction,
  downloadAssistantCsvAction,
  runAssistantAction,
  setAiConsentAction,
  type AssistantPendingAction,
  type AssistantRosterPlayer,
  type AssistantSurveySummary,
  type AssistantTrainingRoster,
} from "@/app/actions/assistant";
import {
  AI_CONSENT_TEXT,
  hasValidAiConsent,
  needsAiConsentPrompt,
  type AiConsentDecision,
  type AiConsentState,
} from "@/lib/assistant/consent";
import { looksLikePlayerList, parseRosterText } from "@/lib/roster-parser";
import { isCsvGenerationRequest } from "@/lib/assistant/local-csv";
import { ABSENCE_REASONS } from "@/components/landing/copy";
import {
  COMMAND_SCOPE_LABEL,
  getCommandHints,
  todayAsPolishDate,
  type CommandAudience,
} from "@/lib/assistant-commands";
import type { CsvPlayerRecord } from "@/app/actions/admin";
import {
  usePersistentAssistantState,
  type ChatMessage,
} from "@/components/assistant/assistant-persistence";
import {
  ASSISTANT_SUBTITLES,
  getAssistantSuggestions,
  getLocalReply,
  type AssistantAudience,
} from "@/lib/assistant-intro";

/** Krótka pauza „asystent pisze…” przed odpowiedzią udzielaną bez AI. */
const LOCAL_THINKING_MS = 650;
/** Maksymalna liczba kroków animacji wypisywania (całość ok. 1,3 s). */
const TYPEWRITER_MAX_TICKS = 70;
const TYPEWRITER_TICK_MS = 18;

function prefersReducedMotion() {
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

function TypingIndicator() {
  return (
    <div
      role="status"
      aria-label="Asystent pisze odpowiedź"
      className="mr-auto flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-3"
    >
      {[0, 1, 2].map((dot) => (
        <span
          key={dot}
          className="size-2 animate-bounce rounded-full bg-primary/70 motion-reduce:animate-none"
          style={{ animationDelay: `${dot * 160}ms`, animationDuration: "900ms" }}
        />
      ))}
      <span className="sr-only">Asystent pisze…</span>
    </div>
  );
}

/** Wypisuje tekst znak po znaku. */
function TypewriterText({
  text,
  onProgress,
  onDone,
}: {
  text: string;
  onProgress: () => void;
  onDone: () => void;
}) {
  const [visible, setVisible] = useState(() => (prefersReducedMotion() ? text.length : 0));
  const callbacks = useRef({ onProgress, onDone });
  useEffect(() => {
    callbacks.current = { onProgress, onDone };
  });

  useEffect(() => {
    const step = Math.max(1, Math.ceil(text.length / TYPEWRITER_MAX_TICKS));
    const timer = window.setInterval(() => {
      setVisible((current) => Math.min(text.length, current + step));
    }, TYPEWRITER_TICK_MS);
    return () => window.clearInterval(timer);
  }, [text]);

  const finished = visible >= text.length;
  useEffect(() => {
    callbacks.current.onProgress();
    if (finished) callbacks.current.onDone();
  }, [visible, finished]);

  return (
    <p className="whitespace-pre-wrap">
      {text.slice(0, visible)}
      {!finished && (
        <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-primary" />
      )}
    </p>
  );
}

function formatTime(value: string) {
  return value ? value.slice(0, 5) : "";
}

function formatPlDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return year && month && day ? `${Number(day)}.${month}.${year}` : isoDate;
}

const OTHER_EXAMPLES: Record<CommandAudience, string[]> = {
  coach: [
    "Pokaż zawodnika Jan Kowalski",
    "Co było na treningu regeneracyjnym z 1 listopada?",
    "Zaplanuj trening U15 w piątek 17:00–18:30 na boisku głównym",
  ],
  coordinator: [
    "Pokaż zawodnika Jan Kowalski",
    "Zaplanuj trening U15 w piątek 17:00–18:30 na boisku głównym",
    "Dodaj do U15 zawodników: Jan Kowalski 2011, Anna Nowak 2012",
  ],
  club_admin: [
    "Pokaż zawodnika Jan Kowalski",
    "Przygotuj CSV dla zawodników: Jan Kowalski 2011, Anna Nowak 2012",
    "Dodaj do U15 zawodników: …",
  ],
  master_admin: [
    "Pokaż zawodnika Jan Kowalski",
    "Przygotuj CSV dla zawodników: …",
    "Zaplanuj trening U15 w piątek 17:00–18:30 na boisku głównym",
  ],
};

/** Przewodnik po komendach: co wolno danej roli i jak o to poprosić. */
function CommandGuide({
  audience,
  disabled,
  onRun,
  onInsert,
  onClose,
}: {
  audience: CommandAudience;
  disabled: boolean;
  onRun: (prompt: string) => void;
  onInsert: (prompt: string) => void;
  onClose?: () => void;
}) {
  const hints = getCommandHints(audience);
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-2 font-bold">
          <Lightbulb className="size-4 text-primary" />Komendy, które wykonam od razu
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij pomoc"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {COMMAND_SCOPE_LABEL[audience]}. Komendy działają bez AI i bez zaznaczania zgody.
      </p>
      <ol className="mt-3 space-y-2">
        {hints.map((hint, index) => (
          <li key={hint.id} className="rounded-lg border border-border bg-background p-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{index + 1}. {hint.label}</p>
                <p className="text-xs text-muted-foreground">{hint.description}</p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => (hint.needsEdit ? onInsert(hint.prompt) : onRun(hint.prompt))}
                className="shrink-0 rounded-lg border border-foreground bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground disabled:opacity-50"
              >
                {hint.needsEdit ? "Uzupełnij" : "Wykonaj"}
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Np. {hint.examples.map((example) => `„${example}”`).join(" albo ")}
            </p>
          </li>
        ))}
      </ol>
      <div className="mt-3 space-y-1 text-[11px] leading-relaxed text-muted-foreground">
        <p><span className="font-semibold text-foreground">Daty:</span> „dziś”, „wczoraj”, „12.11”, „5 listopada”, „w tym tygodniu”, „w zeszłym miesiącu”, „ostatnie 30 dni”.</p>
        <p><span className="font-semibold text-foreground">Drużyna:</span> dopisz np. „U15” albo „drużyny Orły”.</p>
        <p><span className="font-semibold text-foreground">Inne polecenia (przez Azure OpenAI):</span> {OTHER_EXAMPLES[audience].map((example) => `„${example}”`).join(", ")}.</p>
        <p>Do tej listy wrócisz w każdej chwili przyciskiem z żarówką u góry okna.</p>
      </div>
    </div>
  );
}

function absenceLabel(reason: string | null) {
  return ABSENCE_REASONS.find((item) => item.id === reason)?.label ?? "bez powodu";
}

function RosterBadge({ player }: { player: AssistantRosterPlayer }) {
  const base = "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold";
  if (player.present === null) return <span className={`${base} bg-muted text-muted-foreground`}>nieoceniony</span>;
  if (!player.present) {
    return <span className={`${base} bg-destructive/10 text-destructive`}>nieobecny · {absenceLabel(player.absenceReason)}</span>;
  }
  if (player.score === "+") return <span className={`${base} bg-primary/15 text-primary`}>powyżej (+)</span>;
  if (player.score === "-") return <span className={`${base} bg-amber-500/15 text-amber-700 dark:text-amber-300`}>słabiej (−)</span>;
  if (player.score === "0") return <span className={`${base} bg-muted text-foreground`}>typowo (0)</span>;
  return <span className={`${base} bg-muted text-muted-foreground`}>obecny</span>;
}

function TrainingRosterCard({ roster }: { roster: AssistantTrainingRoster }) {
  return (
    <div className="rounded-lg border border-border bg-background p-2 text-foreground">
      <p className="font-bold">
        {formatPlDate(roster.date)}{roster.startTime ? ` · ${roster.startTime}–${roster.endTime}` : ""}
      </p>
      <p>
        {roster.teamName}{roster.field ? ` · ${roster.field}` : ""}{" "}
        <span className="text-muted-foreground">({roster.status})</span>
      </p>
      {roster.topic && <p className="text-muted-foreground">{roster.topic}</p>}
      <p className="mt-1 text-xs font-semibold">
        {roster.evaluated
          ? `Obecni: ${roster.presentCount}/${roster.players.length} · nieobecni: ${roster.absentCount}`
          : `Trening nieoceniony · aktualny skład: ${roster.players.length}`}
      </p>
      <div className="mt-2 max-h-64 overflow-auto">
        {roster.players.map((player) => (
          <div key={player.id} className="flex items-center justify-between gap-2 border-t border-border py-1.5 text-xs">
            <span className="font-semibold">
              {player.href ? (
                <a href={player.href} className="hover:text-primary hover:underline">{player.firstName} {player.lastName}</a>
              ) : (
                `${player.firstName} ${player.lastName}`
              )}
              {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ""}
              {player.isGuest && <span className="ml-1 text-muted-foreground">(gość)</span>}
            </span>
            <RosterBadge player={player} />
          </div>
        ))}
        {roster.players.length === 0 && <p className="border-t border-border py-1.5 text-xs text-muted-foreground">Brak zawodników.</p>}
      </div>
      {roster.href && (
        <a href={roster.href} className="mt-1 inline-block font-semibold text-primary underline">Otwórz trening</a>
      )}
    </div>
  );
}

function SurveySummaryCard({ summary }: { summary: AssistantSurveySummary }) {
  return (
    <div className="rounded-lg border border-border bg-background p-2 text-foreground">
      <p className="font-bold">{formatPlDate(summary.date)} · {summary.teamName}</p>
      {summary.topic && <p className="text-muted-foreground">{summary.topic}</p>}
      <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px]">
        <div className="rounded-md bg-muted/60 px-1 py-1.5">
          <p className="text-muted-foreground">Wypełnione</p>
          <p className="text-sm font-bold">{summary.completed}/{summary.sent}</p>
        </div>
        <div className="rounded-md bg-muted/60 px-1 py-1.5">
          <p className="text-muted-foreground">Zmęczenie</p>
          <p className={`text-sm font-bold ${(summary.avgFatigue ?? 0) >= 4 ? "text-destructive" : ""}`}>
            {summary.avgFatigue ?? "–"}/5
          </p>
        </div>
        <div className="rounded-md bg-muted/60 px-1 py-1.5">
          <p className="text-muted-foreground">Zadowolenie</p>
          <p className="text-sm font-bold">{summary.avgSatisfaction ?? "–"}/5</p>
        </div>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-primary">Odpowiedzi zawodników</summary>
        <div className="mt-1 max-h-56 overflow-auto">
          {summary.responses.map((response) => (
            <div key={response.playerId} className="border-t border-border py-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{response.firstName} {response.lastName}</span>
                {response.completed ? (
                  <span className={(response.fatigue ?? 0) >= 4 ? "font-bold text-destructive" : "text-muted-foreground"}>
                    zmęczenie {response.fatigue ?? "–"} · zadowolenie {response.satisfaction ?? "–"}
                  </span>
                ) : (
                  <span className="text-muted-foreground">brak odpowiedzi</span>
                )}
              </div>
              {response.note && <p className="mt-0.5 italic text-muted-foreground">„{response.note}”</p>}
            </div>
          ))}
        </div>
      </details>
      {summary.href && (
        <a href={summary.href} className="mt-1 inline-block font-semibold text-primary underline">Otwórz trening</a>
      )}
    </div>
  );
}

function ProposalPreview({
  proposal,
  isConfirming,
  onConfirm,
  onCancel,
}: {
  proposal: AssistantPendingAction;
  isConfirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs">
      {proposal.kind === "create_players" ? (
        <>
          <p className="font-bold">
            {proposal.players.length} zawodników · drużyna {proposal.teamName}
          </p>
          <div className="mt-2 max-h-36 overflow-auto">
            <table className="w-full text-left">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 pr-2">Zawodnik</th>
                  <th className="py-1 pr-2">Rocznik</th>
                  <th className="py-1">Kontakt</th>
                </tr>
              </thead>
              <tbody>
                {proposal.players.map((player, index) => (
                  <tr key={`${player.firstName}-${player.lastName}-${index}`} className="border-t border-border/70">
                    <td className="py-1 pr-2">{player.firstName} {player.lastName}</td>
                    <td className="py-1 pr-2">{player.birthYear}</td>
                    <td className="py-1">
                      {player.parentPhone || player.phone || "brak"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <p className="font-bold">Nowy trening · {proposal.teamName}</p>
          <p className="mt-1 text-muted-foreground">
            {proposal.date}, {proposal.startTime}–{proposal.endTime} · {proposal.fieldName}
          </p>
          {proposal.topic && <p className="mt-1">{proposal.topic}</p>}
          {proposal.mainGoal && <p className="mt-1 text-muted-foreground">Cel: {proposal.mainGoal}</p>}
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onConfirm}
          disabled={isConfirming}
          className="inline-flex items-center gap-1.5 rounded-lg border border-foreground bg-primary px-3 py-2 font-bold text-primary-foreground disabled:opacity-60"
        >
          {isConfirming ? <LoaderCircle className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          Potwierdź i zapisz
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isConfirming}
          className="rounded-lg border border-border px-3 py-2 font-semibold hover:bg-muted disabled:opacity-60"
        >
          Anuluj
        </button>
      </div>
    </div>
  );
}

export function AssistantWidget({
  userId,
  audience,
  initialAiConsent,
  aiConsentRequired = true,
}: {
  userId: string;
  audience: AssistantAudience;
  initialAiConsent?: AiConsentState;
  aiConsentRequired?: boolean;
}) {
  const [assistantState, updateAssistantState] = usePersistentAssistantState(userId);
  const { isOpen, input, messages } = assistantState;
  const [aiConsent, setAiConsent] = useState<AiConsentState>(
    initialAiConsent ?? { decision: null, version: null, at: null }
  );
  const [showConsentDialog, setShowConsentDialog] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [isSavingConsent, setIsSavingConsent] = useState(false);
  const openedForConsentRef = useRef(false);
  // Gość (niezalogowany) dostaje wyłącznie odpowiedzi lokalne, bez modelu AI.
  const aiEnabled = audience !== "guest";
  const hasConsent = aiEnabled && (!aiConsentRequired || hasValidAiConsent({
    ai_consent_decision: aiConsent.decision,
    ai_consent_version: aiConsent.version,
    ai_consent_at: aiConsent.at,
  }));
  const consentModalVisible = aiConsentRequired && aiEnabled && isOpen && (showConsentDialog || needsAiConsentPrompt(aiConsent));
  const commandAudience: CommandAudience | null = audience === "guest" ? null : audience;
  const suggestions = getAssistantSuggestions(audience);
  const commandHints = commandAudience ? getCommandHints(commandAudience) : [];
  const [showHelp, setShowHelp] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [isSending, setIsSending] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [animatingId, setAnimatingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const thinkingTimer = useRef<number | null>(null);
  const isBusy = isSending || isThinking;

  useEffect(() => {
    if (isOpen) {
      document.documentElement.dataset.assistantOpen = "true";
    } else {
      delete document.documentElement.dataset.assistantOpen;
    }

    return () => {
      delete document.documentElement.dataset.assistantOpen;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!aiEnabled || !aiConsentRequired) return;
    function handleOpenConsent() {
      openedForConsentRef.current = true;
      updateAssistantState((prev) => ({ ...prev, isOpen: true }));
      setShowMenu(false);
      setShowConsentDialog(true);
    }
    window.addEventListener("forma:open-ai-consent", handleOpenConsent);
    return () => {
      window.removeEventListener("forma:open-ai-consent", handleOpenConsent);
    };
  }, [aiEnabled, aiConsentRequired, updateAssistantState]);

  const scrollToBottom = useCallback(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, []);

  // Przy pustej rozmowie zostajemy na górze (powitanie i przewodnik), potem trzymamy się dołu.
  const hasConversation = messages.length > 0;
  const helpRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = scrollRef.current;
    const help = helpRef.current;
    if (showHelp && container && help) {
      // Pokaż początek listy komend, nie jej koniec.
      container.scrollTop += help.getBoundingClientRect().top - container.getBoundingClientRect().top - 8;
      return;
    }
    if (hasConversation) scrollToBottom();
  }, [messages.length, hasConversation, isBusy, isOpen, showHelp, scrollToBottom]);

  /** Wstawia komendę z dzisiejszą datą do pola, żeby użytkownik mógł ją zmienić przed wysłaniem. */
  function insertPrompt(prompt: string) {
    setShowHelp(false);
    const text = `${prompt} ${todayAsPolishDate()}`;
    if (!updateAssistantState((current) => ({ ...current, isOpen: true, input: text }))) {
      setErrorMessage("Nie udało się wstawić polecenia.");
      return;
    }
    window.setTimeout(() => {
      const element = inputRef.current;
      if (!element) return;
      element.focus();
      element.setSelectionRange(text.length, text.length);
    }, 0);
  }

  function runPrompt(prompt: string) {
    setShowHelp(false);
    void sendMessage(prompt);
  }

  useEffect(() => () => {
    if (thinkingTimer.current) window.clearTimeout(thinkingTimer.current);
  }, []);
  const [isDownloading, setIsDownloading] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function answerLocally(message: string, reply: string) {
    setErrorMessage(null);
    const saved = updateAssistantState((current) => ({
      ...current,
      isOpen: true,
      input: current.input.trim() === message ? "" : current.input,
      messages: [...current.messages, { id: crypto.randomUUID(), role: "user", content: message }],
    }));
    if (!saved) {
      setErrorMessage("Nie udało się zapisać rozmowy w tej karcie przeglądarki.");
      return;
    }
    // Krótka animacja „pisze…”, potem odpowiedź wypisywana znak po znaku.
    setIsThinking(true);
    thinkingTimer.current = window.setTimeout(() => {
      const id = crypto.randomUUID();
      setAnimatingId(id);
      setIsThinking(false);
      updateAssistantState((current) => ({
        ...current,
        messages: [...current.messages, { id, role: "assistant", content: reply }],
      }));
    }, LOCAL_THINKING_MS);
  }

  async function handleConsentDecision(decision: AiConsentDecision) {
    if (isSavingConsent) return;
    setIsSavingConsent(true);
    setErrorMessage(null);
    try {
      const result = await setAiConsentAction(decision);
      if (!result.success || !result.consent) {
        setErrorMessage(result.error || "Nie udało się zapisać zgody na AI.");
        return;
      }
      setAiConsent(result.consent);
      setShowConsentDialog(false);
      if (openedForConsentRef.current) {
        openedForConsentRef.current = false;
        updateAssistantState((prev) => ({ ...prev, isOpen: false }));
      }
      window.dispatchEvent(
        new CustomEvent("forma:ai-consent-changed", {
          detail: hasValidAiConsent({
            ai_consent_decision: result.consent.decision,
            ai_consent_version: result.consent.version,
            ai_consent_at: result.consent.at,
          }),
        })
      );
    } catch {
      setErrorMessage("Nie udało się zapisać zgody na AI.");
    } finally {
      setIsSavingConsent(false);
    }
  }

  async function sendMessage(rawMessage: string, options: { requiresAi?: boolean } = {}) {
    const message = rawMessage.trim();
    if (!message || isBusy) return;

    // Lista zawodników (≥2 linie z rocznikiem lub tabulatory): parsujemy lokalnie.
    // Działa zarówno ze zgodą, jak i bez zgody.
    if (aiEnabled && !isCsvGenerationRequest(message) && looksLikePlayerList(message)) {
      const parsed = parseRosterText(message, {
        currentYear: new Date().getFullYear(),
        nameOrder: "auto",
      });
      const uncertainCount = parsed.rows.filter(
        (row) =>
          !row.firstName.value ||
          !row.lastName.value ||
          !row.birthYear.value ||
          row.firstName.confidence === "guess" ||
          row.lastName.confidence === "guess" ||
          row.birthYear.confidence === "guess" ||
          row.jerseyNumber.confidence === "guess"
      ).length;
      setErrorMessage(null);
      updateAssistantState((current) => ({
        ...current,
        input: "",
        messages: [
          ...current.messages,
          { id: crypto.randomUUID(), role: "user", content: message },
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content:
              `Rozpoznałem lokalnie ${parsed.rows.length} ${parsed.rows.length === 1 ? "wiersz" : "wierszy"} (bez wysyłania listy do AI).` +
              (uncertainCount > 0 ? ` Do sprawdzenia: ${uncertainCount}.` : ""),
            rosterPreview: {
              rawText: message,
              count: parsed.rows.length,
              uncertainCount,
            },
          },
        ],
      }));
      return;
    }

    // Dla gościa lub użytkownika ze zgodą: szybkie lokalne FAQ/small talk/moderacja.
    // Dla zalogowanego bez zgody kierujemy do serwera (komenda -> lokalne FAQ -> komunikat podstawowy).
    if (!aiEnabled || hasConsent) {
      const local = options.requiresAi ? null : getLocalReply(message, audience);
      if (local) {
        answerLocally(message, local.reply);
        return;
      }
    }
    if (!aiEnabled) return;

    const history = messages.map((message) => ({
      role: message.role,
      content: message.content,
      hasDatabaseResults:
        message.role === "assistant" &&
        Boolean(
          message.trainings?.length ||
            message.players?.length ||
            message.teams?.length ||
            message.trainingRosters?.length ||
            message.surveySummaries?.length
        ),
    }));
    setErrorMessage(null);
    setIsSending(true);
    const savedUserMessage = updateAssistantState((current) => ({
      ...current,
      input: "",
      messages: [...current.messages, {
        id: crypto.randomUUID(),
        role: "user",
        content: message,
      }],
    }));
    if (!savedUserMessage) {
      setErrorMessage("Nie udało się zapisać rozmowy w tej karcie przeglądarki.");
      setIsSending(false);
      return;
    }

    try {
      const result = await runAssistantAction(message, history);
      if (!result.success || !result.data) {
        setErrorMessage(result.error || "Nie udało się wykonać polecenia.");
        return;
      }
      const data = result.data;
      const replyId = crypto.randomUUID();
      setAnimatingId(replyId);
      const savedAssistantMessage = updateAssistantState((current) => ({
        ...current,
        messages: [...current.messages, {
          id: replyId,
          role: "assistant",
          content: data.reply,
          openPage: data.openPage,
          trainings: data.trainings,
          players: data.players,
          teams: data.teams,
          trainingRosters: data.trainingRosters,
          surveySummaries: data.surveySummaries,
          csvRecords: data.csvRecords,
          proposal: data.proposal,
        }],
      }));
      if (!savedAssistantMessage) {
        setErrorMessage("Odpowiedź powstała, ale nie udało się zachować jej w tej karcie.");
      }
    } catch {
      setErrorMessage("Nie udało się połączyć z asystentem. Spróbuj ponownie.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendMessage(input);
  }

  async function handleDownload(messageId: string, records: CsvPlayerRecord[]) {
    setIsDownloading(messageId);
    setErrorMessage(null);
    try {
      const result = await downloadAssistantCsvAction(records);
      if (!result.success || !result.csv) {
        setErrorMessage(result.error || "Nie udało się przygotować CSV.");
        return;
      }
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `forma_zawodnicy_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErrorMessage("Nie udało się przygotować pliku CSV. Spróbuj ponownie.");
    } finally {
      setIsDownloading(null);
    }
  }

  async function handleConfirm(message: ChatMessage) {
    if (!message.proposal || isConfirming) return;
    setIsConfirming(message.id);
    setErrorMessage(null);
    try {
      const result = await confirmAssistantAction(message.proposal);
      const savedResult = updateAssistantState((current) => ({
        ...current,
        messages: current.messages.map((item) =>
        item.id === message.id
          ? {
              ...item,
              content: `${item.content}\n\n${result.message}`,
              proposal: undefined,
            }
          : item
        ),
      }));
      if (!savedResult) {
        setErrorMessage("Operacja została obsłużona, ale nie udało się zachować jej wyniku w rozmowie.");
      }
      if (!result.success) setErrorMessage(result.message);
    } catch {
      setErrorMessage("Nie udało się zapisać danych. Sprawdź połączenie i spróbuj ponownie.");
    } finally {
      setIsConfirming(null);
    }
  }

  function handleCancel(messageId: string) {
    const saved = updateAssistantState((current) => ({
      ...current,
      messages: current.messages.map((message) =>
        message.id === messageId
          ? { ...message, content: `${message.content}\n\nOperacja została anulowana.`, proposal: undefined }
          : message
      ),
    }));
    if (!saved) setErrorMessage("Nie udało się zachować anulowania w rozmowie.");
  }

  return (
    <>
      {isOpen && (
        <section
          aria-label="Asystent FORMA"
          className="fixed inset-x-3 bottom-[max(132px,calc(120px+env(safe-area-inset-bottom)))] z-[60] flex h-[min(680px,calc(100dvh-9.25rem-env(safe-area-inset-bottom)))] flex-col overflow-hidden rounded-2xl border-2 border-foreground bg-background shadow-[5px_5px_0_0_var(--foreground)] sm:inset-x-auto sm:bottom-[max(144px,calc(120px+env(safe-area-inset-bottom)))] sm:right-6 sm:h-[min(680px,calc(100dvh-10rem-env(safe-area-inset-bottom)))] sm:w-[min(440px,calc(100vw-3rem))]"
        >
          <header className="flex items-center justify-between border-b border-border bg-card px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-primary/10 p-2 text-primary"><Bot className="size-5" /></span>
              <div>
                <h2 className="font-heading text-lg uppercase">Asystent FORMA</h2>
                <p className="text-[11px] text-muted-foreground">{ASSISTANT_SUBTITLES[audience]}</p>
              </div>
            </div>
            <div className="relative flex items-center gap-1">
              {commandAudience && (
                <button
                  type="button"
                  onClick={() => setShowHelp((current) => !current)}
                  aria-label={showHelp ? "Ukryj listę komend" : "Pokaż listę komend"}
                  aria-pressed={showHelp}
                  title="Co mogę zrobić?"
                  className={`rounded-lg p-2 hover:bg-muted hover:text-foreground ${showHelp ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}
                >
                  <Lightbulb className="size-5" />
                </button>
              )}
              {aiEnabled && aiConsentRequired && (
                <button
                  type="button"
                  onClick={() => setShowMenu((current) => !current)}
                  aria-label="Menu asystenta"
                  aria-expanded={showMenu}
                  className={`rounded-lg p-2 hover:bg-muted hover:text-foreground ${showMenu ? "bg-primary/10 text-primary" : "text-muted-foreground"}`}
                >
                  <MoreVertical className="size-5" />
                </button>
              )}
              {aiEnabled && aiConsentRequired && showMenu && (
                <div
                  role="menu"
                  aria-label="Opcje asystenta"
                  className="absolute right-0 top-11 z-20 w-72 rounded-xl border-2 border-foreground bg-card p-1.5 shadow-[3px_3px_0_0_var(--foreground)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShowMenu(false);
                      setShowConsentDialog(true);
                    }}
                    className="flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-muted"
                  >
                    Zgoda na AI: {hasConsent ? "włączona" : "wyłączona"} — zmień
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!updateAssistantState((current) => ({ ...current, isOpen: false }))) {
                    setErrorMessage("Nie udało się zachować stanu asystenta.");
                  }
                }}
                aria-label="Zamknij asystenta"
                className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronDown className="size-5" />
              </button>
            </div>
          </header>

          {aiEnabled && (
            <div className="border-b border-border bg-muted/30 px-4 py-2 text-[11px] leading-relaxed text-muted-foreground">
              Asystent AI korzysta z usługi Azure OpenAI firmy Microsoft. Dane są przechowywane w Unii Europejskiej, a samo generowanie odpowiedzi może odbywać się w centrach danych Microsoftu poza UE. Treści nie są używane do trenowania modeli. Imiona i nazwiska zawodników są przed wysłaniem zastępowane znacznikami.
            </div>
          )}

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="rounded-xl border border-border bg-card p-4 text-sm">
                <p className="font-bold">Cześć, tu Asystent FORMA!</p>
                <p className="mt-1 text-muted-foreground">
                  {aiEnabled
                    ? "Pierwszy raz? Kliknij zieloną komendę pod rozmową (np. „Wyświetl treningi”) albo przewiń niżej do listy komend z opisami. Pokazuję tylko dane, do których masz dostęp w swojej roli."
                    : "Zapytaj mnie, do czego służę, a opowiem Ci o systemie FORMA."}
                </p>
                <p className="mt-3 text-xs font-semibold text-muted-foreground">Najczęstsze pytania:</p>
                <div className="mt-2 flex flex-col items-start gap-1.5">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion.text}
                      type="button"
                      onClick={() => void sendMessage(suggestion.text, { requiresAi: suggestion.requiresAi })}
                      disabled={isBusy}
                      className="rounded-lg border border-border px-2.5 py-1.5 text-left text-xs font-semibold transition hover:border-primary/50 hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                    >
                      {suggestion.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.length === 0 && commandAudience && (
              <CommandGuide
                audience={commandAudience}
                disabled={isBusy}
                onRun={runPrompt}
                onInsert={insertPrompt}
              />
            )}

            {messages.map((message) => (
              <article
                key={message.id}
                className={`min-w-0 max-w-[94%] break-words rounded-xl px-3 py-2 text-sm ${
                  message.role === "user"
                    ? "ml-auto bg-primary text-primary-foreground"
                    : "mr-auto border border-border bg-card"
                }`}
              >
                {message.role === "assistant" && message.id === animatingId ? (
                  <TypewriterText
                    text={message.content}
                    onProgress={scrollToBottom}
                    onDone={() => setAnimatingId((current) => (current === message.id ? null : current))}
                  />
                ) : (
                  <p className="whitespace-pre-wrap">{message.content}</p>
                )}

                {message.id !== animatingId && (
                <>
                {message.rosterPreview && (
                  <div className="mt-2 space-y-2 rounded-lg border-2 border-foreground/20 bg-background p-2.5 text-foreground">
                    <p className="font-mono text-xs font-bold">
                      Podgląd lokalny: {message.rosterPreview.count} wierszy
                      {message.rosterPreview.uncertainCount > 0
                        ? ` · ${message.rosterPreview.uncertainCount} do sprawdzenia`
                        : ""}
                    </p>
                    <a
                      href="/admin/zawodnicy"
                      onClick={() => {
                        try {
                          sessionStorage.setItem(
                            "forma-roster-wizard-draft",
                            message.rosterPreview?.rawText || ""
                          );
                        } catch {
                          // ignore storage errors
                        }
                      }}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border-2 border-foreground bg-primary px-3.5 py-2 font-heading text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] transition active:scale-95"
                    >
                      Otwórz w kreatorze
                    </a>
                  </div>
                )}

                {message.openPage && (
                  <div className="mt-2">
                    <a
                      href={message.openPage.href}
                      className="inline-flex min-h-10 items-center justify-center rounded-xl border-2 border-foreground bg-primary px-3.5 py-2 font-heading text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] transition active:scale-95"
                    >
                      Przejdź do: {message.openPage.label}
                    </a>
                  </div>
                )}

                {message.trainings && message.trainings.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {message.trainings.map((training) => (
                      <div key={training.id} className="rounded-lg border border-border bg-background p-2 text-foreground">
                        <p className="font-bold">{training.date} · {formatTime(training.startTime)}–{formatTime(training.endTime)}</p>
                        <p>{training.teamName}{training.field ? ` · ${training.field}` : ""}</p>
                        {training.topic && <p className="text-muted-foreground">{training.topic}</p>}
                        {training.trainingType && (
                          <p className="mt-1 text-muted-foreground">Rodzaj: {training.trainingType}</p>
                        )}
                        {training.mainGoal && (
                          <p className="mt-1">Cel: {training.mainGoal}</p>
                        )}
                        {training.organizationalNote && (
                          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                            Notatka: {training.organizationalNote}
                          </p>
                        )}
                        {training.href && (
                          <a href={training.href} className="mt-1 inline-block font-semibold text-primary underline">
                            Otwórz trening
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {message.players && message.players.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {message.players.map((player) => (
                      <div key={player.id} className="rounded-lg border border-border bg-background p-2 text-foreground">
                        <p className="font-bold">
                          {player.firstName} {player.lastName}
                          {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ""}
                        </p>
                        <p className="text-muted-foreground">
                          {player.teamName}{player.birthYear ? ` · rocznik ${player.birthYear}` : ""}
                        </p>
                        <a href={player.href || "#"} className="mt-1 inline-block font-semibold text-primary underline">
                          Otwórz kartę zawodnika
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {message.teams && message.teams.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {message.teams.map((team) => (
                      <div key={team.id} className="rounded-lg border border-border bg-background p-2 text-foreground">
                        <p className="font-bold">
                          {team.name}{team.ageGroup ? ` · ${team.ageGroup}` : ""}
                        </p>
                        <p className="mb-2 text-muted-foreground">
                          {team.playerCount} {team.playerCount === 1 ? "zawodnik" : "zawodników"}
                        </p>
                        <div className="max-h-64 space-y-1 overflow-auto">
                          {team.players.map((player) => (
                            <div key={player.id} className="flex items-center justify-between border-t border-border py-1.5 text-xs">
                              <span className="font-semibold">
                                {player.firstName} {player.lastName}
                                {player.jerseyNumber != null ? ` · #${player.jerseyNumber}` : ""}
                              </span>
                              <span className="text-muted-foreground">
                                {player.birthYear ? `Rocznik ${player.birthYear}` : ""}
                              </span>
                            </div>
                          ))}
                        </div>
                        {team.href && (
                          <a href={team.href} className="mt-2 inline-block font-semibold text-primary underline">
                            Otwórz drużyny
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {message.trainingRosters && message.trainingRosters.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {message.trainingRosters.map((roster) => (
                      <TrainingRosterCard key={roster.trainingId} roster={roster} />
                    ))}
                  </div>
                )}

                {message.surveySummaries && message.surveySummaries.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {message.surveySummaries.map((summary) => (
                      <SurveySummaryCard key={summary.trainingId} summary={summary} />
                    ))}
                  </div>
                )}

                {message.csvRecords && (
                  <div className="mt-3 rounded-lg border border-border bg-background p-2 text-foreground">
                    <p className="font-bold">Podgląd: {message.csvRecords.length} wierszy CSV</p>
                    <div className="mt-2 max-h-36 overflow-auto text-xs">
                      {message.csvRecords.map((player, index) => {
                        const details = [
                          player.birthYear,
                          player.jerseyNumber ? `#${player.jerseyNumber}` : null,
                          player.phone || player.parentPhone,
                          player.email || player.parentEmail,
                          player.parentName ? `opiekun: ${player.parentName}` : null,
                        ].filter(Boolean);
                        return (
                          <p key={`${player.firstName}-${player.lastName}-${index}`} className="border-t border-border py-1">
                            <span className="font-medium">{player.firstName} {player.lastName}</span>
                            {details.length > 0 && (
                              <span className="text-muted-foreground"> · {details.join(" · ")}</span>
                            )}
                          </p>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownload(message.id, message.csvRecords || [])}
                      disabled={isDownloading === message.id}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-foreground bg-primary px-3 py-2 text-xs font-bold text-primary-foreground disabled:opacity-60"
                    >
                      {isDownloading === message.id
                        ? <LoaderCircle className="size-3.5 animate-spin" />
                        : <Download className="size-3.5" />}
                      Pobierz CSV
                    </button>
                  </div>
                )}

                {message.proposal && (
                  <ProposalPreview
                    proposal={message.proposal}
                    isConfirming={isConfirming === message.id}
                    onConfirm={() => void handleConfirm(message)}
                    onCancel={() => handleCancel(message.id)}
                  />
                )}
                </>
                )}
              </article>
            ))}

            {isBusy && <TypingIndicator />}

            {showHelp && commandAudience && messages.length > 0 && (
              <div ref={helpRef}>
                <CommandGuide
                  audience={commandAudience}
                  disabled={isBusy}
                  onRun={runPrompt}
                  onInsert={insertPrompt}
                  onClose={() => setShowHelp(false)}
                />
              </div>
            )}
          </div>

          {errorMessage && (
            <p role="alert" className="border-t border-destructive/20 bg-destructive/5 px-4 py-2 text-xs text-destructive">
              {errorMessage}
            </p>
          )}

          <div className="flex items-center gap-2 border-t border-border bg-card px-3 pt-3">
            <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" />Sugestie:
            </span>
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]" aria-label="Sugerowane pytania">
              {commandHints.map((hint) => (
                <button
                  key={hint.id}
                  type="button"
                  onClick={() => (hint.needsEdit ? insertPrompt(hint.prompt) : runPrompt(hint.prompt))}
                  disabled={isBusy}
                  title={hint.description}
                  className="shrink-0 whitespace-nowrap rounded-full border border-foreground bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
                >
                  {hint.label}
                </button>
              ))}
              {suggestions.map((suggestion) => (
                <button
                  key={suggestion.text}
                  type="button"
                  onClick={() => void sendMessage(suggestion.text, { requiresAi: suggestion.requiresAi })}
                  disabled={isBusy}
                  title={suggestion.requiresAi ? "Wymaga sprawdzenia danych klubu (Azure OpenAI)" : undefined}
                  className="shrink-0 whitespace-nowrap rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary transition hover:bg-primary/20 disabled:opacity-50"
                >
                  {suggestion.text}
                </button>
              ))}
            </div>
          </div>

          {aiEnabled && consentModalVisible && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ai-consent-dialog-title"
              className="absolute inset-0 z-30 flex items-center justify-center bg-background/85 p-4 backdrop-blur-sm"
            >
              <div className="w-full max-w-sm space-y-4 rounded-2xl border-2 border-foreground bg-card p-5 shadow-[4px_4px_0_0_var(--foreground)]">
                <h3 id="ai-consent-dialog-title" className="font-heading text-xl uppercase tracking-tight">
                  Zgoda na AI
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {AI_CONSENT_TEXT}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={isSavingConsent}
                    onClick={() => void handleConsentDecision("accepted")}
                    className="min-h-10 w-full rounded-xl border-2 border-foreground bg-primary px-4 py-2 font-heading text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] transition active:scale-95 disabled:opacity-60"
                  >
                    Akceptuję
                  </button>
                  <button
                    type="button"
                    disabled={isSavingConsent}
                    onClick={() => void handleConsentDecision("declined")}
                    className="min-h-10 w-full rounded-xl border-2 border-foreground/20 bg-background px-4 py-2 font-heading text-xs font-bold uppercase tracking-wider text-foreground transition hover:bg-muted disabled:opacity-60"
                  >
                    Nie, tylko podstawowe odpowiedzi
                  </button>
                </div>
              </div>
            </div>
          )}

          {aiEnabled && !hasConsent && (
          <div className="border-t border-border bg-card px-3 pt-2">
            <p className="font-mono text-[11px] font-semibold text-muted-foreground">
              Tryb podstawowy, bez AI
            </p>
          </div>
          )}
          <form onSubmit={handleSubmit} className="flex items-end gap-2 bg-card p-3 pt-2">
            <label className="sr-only" htmlFor="forma-assistant-prompt">Polecenie dla asystenta</label>
            <textarea
              ref={inputRef}
              id="forma-assistant-prompt"
              value={input}
              onChange={(event) => {
                if (!updateAssistantState((current) => ({
                  ...current,
                  input: event.target.value,
                }))) {
                  setErrorMessage("Nie udało się zachować wpisywanego polecenia.");
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              maxLength={3000}
              rows={2}
              placeholder={aiEnabled ? "Napisz, czego potrzebujesz…" : "Zadaj pytanie…"}
              className="max-h-28 min-h-11 flex-1 resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              aria-label="Wyślij polecenie"
              disabled={!input.trim() || isBusy}
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-foreground bg-primary text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => {
          if (!updateAssistantState((current) => ({ ...current, isOpen: !current.isOpen }))) {
            setErrorMessage("Nie udało się zachować stanu asystenta.");
          }
        }}
        aria-label={isOpen ? "Zamknij Asystenta FORMA" : "Otwórz Asystenta FORMA"}
        data-state={isOpen ? "open" : "closed"}
        className="assistant-fab fixed right-[12px] bottom-[max(12px,env(safe-area-inset-bottom))] z-[60] inline-flex size-[48px] items-center justify-center overflow-hidden rounded-full border-2 border-foreground p-0 font-bold text-primary-foreground shadow-[3px_3px_0_0_var(--foreground)] sm:right-[24px] sm:bottom-[max(24px,env(safe-area-inset-bottom))]"
      >
        <span className="relative z-[1] grid size-[20px] shrink-0 place-items-center">
          <MessageCircle className="assistant-message-icon absolute size-[20px] transition-transform duration-[280ms]" />
          <X className="assistant-close-icon absolute size-[20px] transition-all duration-200" />
        </span>
      </button>
    </>
  );
}
