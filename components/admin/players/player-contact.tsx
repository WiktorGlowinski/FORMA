"use client";

import { Mail, Phone } from "lucide-react";
import type { PlayerItem } from "./types";

interface PlayerContactProps {
  player: Pick<
    PlayerItem,
    "phone" | "email" | "parent_name" | "parent_phone" | "parent_email"
  >;
  isJunior: boolean;
}

export function PlayerContact({ player, isJunior }: PlayerContactProps) {
  if (isJunior) {
    return (
      <div className="space-y-1 min-w-0">
        {player.parent_name && (
          <span className="block font-semibold text-foreground text-[11px]">
            Opiekun: {player.parent_name}
          </span>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {player.parent_phone && (
            <a
              href={`tel:${player.parent_phone}`}
              className="inline-flex items-center gap-1.5 text-primary hover:underline font-bold"
            >
              <Phone className="size-3 shrink-0" />
              <span>{player.parent_phone}</span>
            </a>
          )}
          {player.parent_email && (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground break-all">
              <Mail className="size-3 shrink-0" />
              <span>{player.parent_email}</span>
            </span>
          )}
        </div>
        {(player.phone || player.email) && (
          <div className="text-[10px] text-muted-foreground border-t border-border/50 pt-0.5 mt-0.5 break-all">
            Kontakt gracza: {player.phone || ""}{" "}
            {player.email ? `(${player.email})` : ""}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1 min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {player.phone ? (
          <a
            href={`tel:${player.phone}`}
            className="inline-flex items-center gap-1.5 text-foreground hover:underline font-bold"
          >
            <Phone className="size-3 shrink-0 text-primary" />
            <span>{player.phone}</span>
          </a>
        ) : (
          <span className="text-muted-foreground/60">—</span>
        )}
        {player.email && (
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground break-all">
            <Mail className="size-3 shrink-0 text-muted-foreground" />
            <span>{player.email}</span>
          </span>
        )}
      </div>
    </div>
  );
}
