"use client";

import { useState, useTransition } from "react";
import { Building2 } from "lucide-react";
import { cn } from "cn";
import {
  createClubAdminInviteLinkAction,
  resendClubAdminInviteAction,
  setClubActiveAction,
} from "@/app/actions/master-admin";
import { ActionChip } from "@/components/ui/action-chip";
import { copyInviteLink, InviteLinkNotice, type InviteNotice } from "@/components/master-admin/invite-link-notice";
import type { ClubAdminInfo, ClubInviteStatus } from "@/lib/club-admin-types";

export type MasterClub = {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  created_at: string;
  admins: ClubAdminInfo[];
};

const STATUS_LABELS: Record<ClubInviteStatus, string> = {
  pending: "Zaproszenie oczekuje",
  accepted: "Zaproszenie zaakceptowane",
  unknown: "Status nieznany",
};

const ROW_GRID = "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_14rem] lg:gap-5";

export function ClubsSection({
  clubs,
  paidClubIds,
  onToggleLicense,
  onActiveChange,
}: {
  clubs: MasterClub[];
  paidClubIds: string[];
  onToggleLicense: (clubId: string) => void;
  onActiveChange: (clubId: string, isActive: boolean) => void;
}) {
  return (
    <section aria-labelledby="clubs-heading" className="min-w-0 rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm lg:col-span-2">
      <div className="mb-4 flex items-center gap-2">
        <Building2 className="size-5 text-primary" />
        <h2 id="clubs-heading" className="font-heading text-2xl uppercase">Kluby ({clubs.length})</h2>
      </div>
      <div aria-hidden className={cn("hidden px-3 pb-2 font-heading text-xs font-bold uppercase text-muted-foreground", ROW_GRID)}>
        <span>Klub</span>
        <span>Administrator</span>
        <span>Status klubu</span>
      </div>
      <ul className="space-y-2">
        {clubs.map((club) => (
          <ClubRow
            key={club.id}
            club={club}
            isPaid={paidClubIds.includes(club.id)}
            onToggleLicense={onToggleLicense}
            onActiveChange={onActiveChange}
          />
        ))}
      </ul>
    </section>
  );
}

function ClubRow({
  club,
  isPaid,
  onToggleLicense,
  onActiveChange,
}: {
  club: MasterClub;
  isPaid: boolean;
  onToggleLicense: (clubId: string) => void;
  onActiveChange: (clubId: string, isActive: boolean) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const labelId = `club-active-${club.id}`;

  function toggleActive() {
    const next = !club.is_active;
    setError(null);
    startTransition(async () => {
      const result = await setClubActiveAction(club.id, next);
      if (!result.success) {
        setError(result.error);
        return;
      }
      onActiveChange(club.id, next);
    });
  }

  return (
    <li className={cn("space-y-3 rounded-xl border border-foreground/15 bg-background p-3 lg:space-y-0", ROW_GRID)}>
      <div className="min-w-0">
        <p className="break-words font-bold">{club.name}</p>
        <p className="break-all font-mono text-[11px] text-muted-foreground">{club.slug}</p>
        <p className="mt-1 font-mono text-[10px] text-muted-foreground">{isPaid ? "Licencja oznaczona jako opłacona" : "Licencja nieoznaczona"}</p>
      </div>

      <div className="min-w-0 space-y-3">
        <p className="font-heading text-xs font-bold uppercase text-muted-foreground lg:sr-only">Administrator</p>
        {club.admins.length === 0
          ? <p className="text-sm text-muted-foreground">Brak administratora</p>
          : club.admins.map((admin) => <ClubAdminEntry key={admin.id} clubId={club.id} admin={admin} />)}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <span id={labelId} className="font-mono text-[11px] font-bold">Klub aktywny</span>
          <button
            type="button"
            role="switch"
            aria-checked={club.is_active}
            aria-labelledby={labelId}
            disabled={isPending}
            onClick={toggleActive}
            className={cn(
              "relative inline-flex h-10 w-16 shrink-0 items-center rounded-lg border-2 border-foreground transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none",
              club.is_active ? "bg-primary" : "bg-muted",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "inline-block size-6 rounded-md border-2 border-foreground bg-background transition-transform duration-200 motion-reduce:transition-none",
                club.is_active ? "translate-x-8" : "translate-x-1",
              )}
            />
          </button>
          <span className="font-mono text-[10px] uppercase text-primary">{club.is_active ? "Aktywny" : "Wyłączony"}</span>
        </div>
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <button type="button" onClick={() => onToggleLicense(club.id)} className={`min-h-10 rounded-lg border-2 px-3 py-2 font-mono text-[10px] font-bold uppercase transition ${isPaid ? "border-primary bg-primary text-primary-foreground" : "border-foreground/20 bg-card hover:border-primary hover:text-primary"}`}>{isPaid ? "Opłacona" : "Oznacz opłaconą"}</button>
      </div>
    </li>
  );
}

function ClubAdminEntry({ clubId, admin }: { clubId: string; admin: ClubAdminInfo }) {
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<InviteNotice | null>(null);

  function resend() {
    startTransition(async () => {
      const result = await resendClubAdminInviteAction(clubId, admin.id);
      if (!result.success) {
        setNotice({ tone: "error", message: result.error });
      } else if (result.emailSent) {
        setNotice({ tone: "success", message: `Nowe zaproszenie wysłano na: ${admin.email}. Poprzedni link już nie działa.` });
      } else {
        setNotice({
          tone: "warning",
          message: "Nie udało się wysłać e-maila. Przekaż nowy link samodzielnie. Poprzedni już nie działa.",
          inviteUrl: result.inviteUrl,
        });
      }
    });
  }

  function copyLink() {
    startTransition(async () => {
      const result = await createClubAdminInviteLinkAction(clubId, admin.id);
      if (!result.success) {
        setNotice({ tone: "error", message: result.error });
        return;
      }
      const copied = await copyInviteLink(result.inviteUrl);
      setNotice({
        tone: "success",
        message: `${copied ? "Skopiowano nowy link." : "Nowy link jest gotowy do skopiowania."} Poprzedni już nie działa.`,
        inviteUrl: result.inviteUrl,
      });
    });
  }

  return (
    <div className="min-w-0 space-y-2">
      <div>
        <p className="break-words text-sm font-bold">{admin.fullName}</p>
        <p className="break-all font-mono text-[11px] text-muted-foreground">{admin.email}</p>
        <p className={cn(
          "mt-1 inline-block rounded-md border-2 px-2 py-0.5 font-mono text-[10px] font-bold uppercase",
          admin.inviteStatus === "pending" ? "border-foreground bg-bib/20" : "border-foreground/20",
        )}>
          {STATUS_LABELS[admin.inviteStatus]}
        </p>
      </div>
      {admin.inviteStatus === "pending" && (
        <div className="flex flex-wrap gap-2">
          <ActionChip className="min-h-10" disabled={isPending} onClick={resend}>Wyślij zaproszenie ponownie</ActionChip>
          {!notice?.inviteUrl && (
            <ActionChip className="min-h-10" disabled={isPending} onClick={copyLink}>Skopiuj link</ActionChip>
          )}
        </div>
      )}
      {notice && <InviteLinkNotice notice={notice} disabled={isPending} />}
    </div>
  );
}
