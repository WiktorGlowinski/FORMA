"use client";

import { useState } from "react";
import {
  previewMasterAdminPushAudienceAction,
  sendMasterAdminPushAnnouncementAction,
} from "@/app/actions/master-admin-push";
import type {
  MasterAdminPushAudience,
  MasterAdminPushRoleFilter,
} from "@/lib/master-admin-dashboard-types";
import type { MasterClub } from "@/components/master-admin/clubs-section";

export function MasterAdminPushAnnouncement({ clubs }: { clubs: MasterClub[] }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [clubId, setClubId] = useState("");
  const [role, setRole] = useState<MasterAdminPushRoleFilter>("all");
  const [audience, setAudience] = useState<MasterAdminPushAudience | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function updateClub(value: string) {
    setClubId(value);
    setAudience(null);
    setNotice(null);
  }

  function updateRole(value: string) {
    if (
      value !== "all"
      && value !== "coach"
      && value !== "coordinator"
      && value !== "club_admin"
      && value !== "master_admin"
    ) {
      return;
    }
    setRole(value);
    setAudience(null);
    setNotice(null);
  }

  async function previewAudience() {
    setIsPreviewing(true);
    setError(null);
    setNotice(null);
    try {
      const result = await previewMasterAdminPushAudienceAction({
        clubId: clubId || null,
        role,
      });
      if (!result.success) {
        setAudience(null);
        setError(result.error);
        return;
      }
      setAudience(result.data);
    } catch {
      setAudience(null);
      setError("Nie udało się sprawdzić odbiorców.");
    } finally {
      setIsPreviewing(false);
    }
  }

  async function sendAnnouncement() {
    if (!audience) {
      setError("Najpierw sprawdź liczbę odbiorców i urządzeń.");
      return;
    }
    const confirmed = window.confirm(
      `Wysłać ogłoszenie do ${audience.recipientCount} odbiorców na ${audience.deviceCount} urządzeń?`,
    );
    if (!confirmed) return;

    setIsSending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await sendMasterAdminPushAnnouncementAction({
        title,
        body,
        url,
        filter: { clubId: clubId || null, role },
        expectedRecipientCount: audience.recipientCount,
        expectedDeviceCount: audience.deviceCount,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      const dryRunNotice = result.data.dryRun ? " Tryb testowy: powiadomienia nie zostały dostarczone." : "";
      setNotice(
        `Wysłano na ${result.data.sentCount} urządzeń dla ${result.data.recipientCount} odbiorców. Nieudane: ${result.data.failedCount}.${dryRunNotice}`,
      );
    } catch {
      setError("Nie udało się wysłać ogłoszenia push.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border-2 border-foreground/20 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)] sm:p-5">
      <div>
        <h2 className="font-heading text-2xl font-bold uppercase">Ogłoszenie push</h2>
        <p className="mt-1 text-xs text-muted-foreground">Treść i filtry są sprawdzane ponownie na serwerze przed wysyłką.</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-xs font-bold">
          <span>Tytuł · maks. 60 znaków</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={60}
            required
            className="min-h-11 w-full rounded-lg border-2 border-foreground/20 bg-background px-3 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-bold">
          <span>Adres po kliknięciu</span>
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            maxLength={500}
            required
            className="min-h-11 w-full rounded-lg border-2 border-foreground/20 bg-background px-3 font-mono text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-bold md:col-span-2">
          <span>Treść · maks. 180 znaków</span>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={180}
            required
            rows={3}
            className="w-full rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-sm"
          />
        </label>
        <label className="space-y-1 text-xs font-bold">
          <span>Klub</span>
          <select
            aria-label="Klub odbiorców"
            value={clubId}
            onChange={(event) => updateClub(event.target.value)}
            className="min-h-11 w-full rounded-lg border-2 border-foreground/20 bg-background px-3 text-sm"
          >
            <option value="">Wszystkie kluby</option>
            {clubs.map((club) => <option key={club.id} value={club.id}>{club.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-bold">
          <span>Rola</span>
          <select
            aria-label="Rola odbiorców"
            value={role}
            onChange={(event) => updateRole(event.target.value)}
            className="min-h-11 w-full rounded-lg border-2 border-foreground/20 bg-background px-3 text-sm"
          >
            <option value="all">Wszystkie role</option>
            <option value="club_admin">Administrator klubu</option>
            <option value="coordinator">Koordynator</option>
            <option value="coach">Trener</option>
            <option value="master_admin">Master admin</option>
          </select>
        </label>
      </div>

      {audience && (
        <p role="status" className="rounded-lg border-2 border-foreground/15 bg-background p-3 font-mono text-xs">
          Odbiorcy z aktywną subskrypcją: {audience.recipientCount} · urządzenia: {audience.deviceCount}
        </p>
      )}
      {error && <p role="alert" className="rounded-lg border-2 border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">{error}</p>}
      {notice && <p role="status" className="rounded-lg border-2 border-foreground/15 bg-background p-3 text-xs">{notice}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void previewAudience()}
          disabled={isPreviewing || isSending}
          className="min-h-11 rounded-lg border-2 border-foreground/20 bg-background px-4 font-heading text-xs font-bold uppercase disabled:opacity-60"
        >
          {isPreviewing ? "Sprawdzanie..." : "Podgląd odbiorców"}
        </button>
        <button
          type="button"
          onClick={() => void sendAnnouncement()}
          disabled={
            isSending
            || isPreviewing
            || !audience
            || audience.recipientCount === 0
            || !title.trim()
            || !body.trim()
          }
          className="min-h-11 rounded-lg border-2 border-foreground bg-primary px-4 font-heading text-xs font-bold uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] disabled:opacity-60"
        >
          {isSending ? "Wysyłanie..." : "Wyślij"}
        </button>
      </div>
    </section>
  );
}
