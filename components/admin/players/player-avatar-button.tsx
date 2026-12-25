"use client";

import Image from "next/image";
import { Camera } from "lucide-react";
import type { PlayerItem } from "./types";

interface PlayerAvatarButtonProps {
  player: Pick<PlayerItem, "first_name" | "last_name" | "avatar_url">;
  onClick: () => void;
  sizeClass?: string;
}

export function PlayerAvatarButton({
  player,
  onClick,
  sizeClass = "size-10",
}: PlayerAvatarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group/avatar relative ${sizeClass} shrink-0 cursor-pointer rounded-full`}
      title="Kliknij, aby wgrać lub zmienić zdjęcie"
      aria-label={`Zmień zdjęcie: ${player.first_name} ${player.last_name}`}
    >
      <span className="relative flex size-full items-center justify-center overflow-hidden rounded-full border-2 border-foreground/20 bg-muted shadow-xs transition-all group-hover/avatar:border-primary">
        {player.avatar_url ? (
          <Image
            src={player.avatar_url}
            alt={`${player.first_name} ${player.last_name}`}
            fill
            sizes="48px"
            className="size-full object-cover transition-opacity group-hover/avatar:opacity-60"
          />
        ) : (
          <span className="font-heading text-xs font-bold text-muted-foreground group-hover/avatar:opacity-0 transition-opacity">
            {player.first_name[0]}
            {player.last_name[0]}
          </span>
        )}

        <span className="absolute inset-0 flex items-center justify-center bg-background/80 opacity-0 transition-opacity group-hover/avatar:opacity-100">
          <Camera className="size-4 text-primary" />
        </span>
      </span>

      <span
        aria-hidden="true"
        className="absolute -bottom-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full border border-foreground/30 bg-background text-primary shadow-xs"
      >
        <Camera className="size-2.5" />
      </span>
    </button>
  );
}
