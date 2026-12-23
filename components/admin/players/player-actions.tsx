"use client";

import { ArrowRightLeft, Edit2, Trash2 } from "lucide-react";
import type { PlayerItem } from "./types";

interface PlayerActionsProps {
  player: Pick<PlayerItem, "is_active">;
  canTransfer: boolean;
  onTransfer: () => void;
  onEdit: () => void;
  onDelete: () => void;
  layout?: "table" | "card";
}

export function PlayerActions({
  player,
  canTransfer,
  onTransfer,
  onEdit,
  onDelete,
  layout = "table",
}: PlayerActionsProps) {
  if (layout === "card") {
    return (
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-foreground/20 bg-background px-3 py-2 font-heading text-xs font-bold uppercase tracking-wide text-foreground transition hover:border-primary hover:text-primary cursor-pointer"
        >
          <Edit2 className="size-3.5 shrink-0" />
          Edytuj
        </button>
        <button
          type="button"
          onClick={onTransfer}
          disabled={!canTransfer}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-foreground/20 bg-background px-3 py-2 font-heading text-xs font-bold uppercase tracking-wide text-foreground transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <ArrowRightLeft className="size-3.5 shrink-0" />
          Zmień drużynę
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-2">
      {player.is_active ? (
        <span className="inline-block rounded bg-primary/10 border border-primary/30 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
          Aktywny
        </span>
      ) : (
        <span className="inline-block rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
          Nieaktywny
        </span>
      )}
      <button
        type="button"
        onClick={onTransfer}
        disabled={!canTransfer}
        className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/20 bg-background px-2 py-1 font-heading text-[10px] font-bold uppercase tracking-wide text-foreground transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ArrowRightLeft className="size-3" />
        Zmień drużynę
      </button>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/20 bg-background px-2.5 py-1.5 font-heading text-[10px] font-bold uppercase tracking-wide text-foreground transition hover:border-primary hover:text-primary"
        >
          <Edit2 className="size-3" />
          Edytuj
        </button>
        {player.is_active && (
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center rounded-lg border border-destructive/30 bg-destructive/5 p-1.5 text-destructive transition hover:bg-destructive/15"
            title="Usuń zawodnika"
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
