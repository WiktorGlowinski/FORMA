"use client";

import { BookOpen, Plus } from "lucide-react";
import { SessionPlanBlock } from "@/components/session-plans/editor/session-plan-block";
import type {
  SessionPlanEditorBlock,
  SessionPlanPart as SessionPlanPartKey,
} from "@/lib/session-plan-types";

interface SessionPlanPartProps {
  part: SessionPlanPartKey;
  title: string;
  blocks: SessionPlanEditorBlock[];
  canEdit: boolean;
  canAdd: boolean;
  missingDuration: boolean;
  missingMessage?: string;
  onAdd: (part: SessionPlanPartKey) => void;
  onAddFromLibrary?: (part: SessionPlanPartKey) => void;
  onChange: (id: string, changes: Partial<SessionPlanEditorBlock>) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onRemove: (id: string) => void;
}

export function SessionPlanPart({
  part,
  title,
  blocks,
  canEdit,
  canAdd,
  missingDuration,
  missingMessage,
  onAdd,
  onAddFromLibrary,
  onChange,
  onMove,
  onRemove,
}: SessionPlanPartProps) {
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-foreground/15 pb-2">
        <h2 className="font-heading text-xl uppercase tracking-wide">{title}</h2>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {onAddFromLibrary && (
              <button
                type="button"
                disabled={!canAdd}
                onClick={() => onAddFromLibrary(part)}
                className="flex min-h-11 items-center gap-2 rounded-md border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide disabled:opacity-50 sm:min-h-10"
              >
                <BookOpen className="size-4" aria-hidden="true" />
                Dodaj z biblioteki
              </button>
            )}
            <button
              type="button"
              disabled={!canAdd}
              onClick={() => onAdd(part)}
              className="flex min-h-11 items-center gap-2 rounded-md border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase tracking-wide disabled:opacity-50 sm:min-h-10"
            >
              <Plus className="size-4" aria-hidden="true" />
              Dodaj pusty blok
            </button>
          </div>
        )}
      </div>
      {missingMessage && (
        <p className="font-mono text-xs text-destructive" role="alert">
          {missingMessage}
        </p>
      )}

      {blocks.length > 0 ? (
        <div className="grid min-w-0 gap-3">
          {blocks.map((block, index) => (
            <SessionPlanBlock
              key={block.id}
              block={block}
              index={index}
              count={blocks.length}
              canEdit={canEdit}
              missingDuration={missingDuration}
              onChange={onChange}
              onMove={onMove}
              onRemove={onRemove}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-md border-2 border-dashed border-foreground/20 p-3 font-mono text-xs text-muted-foreground">
          Brak bloków w tej części.
        </p>
      )}
    </section>
  );
}
