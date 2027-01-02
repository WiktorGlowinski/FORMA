"use client";

import { useState } from "react";
import { ActionChip } from "@/components/ui/action-chip";

export type InviteNotice = {
  tone: "success" | "warning" | "error";
  message: string;
  inviteUrl?: string | null;
};

export async function copyInviteLink(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

/** Wynik zaproszenia; gdy e-mail nie wyszedł, pokazuje link do ręcznego przekazania. */
export function InviteLinkNotice({
  notice,
  disabled,
  onResend,
}: {
  notice: InviteNotice;
  disabled: boolean;
  onResend?: () => void;
}) {
  const [copyResult, setCopyResult] = useState<{ url: string; copied: boolean } | null>(null);
  const url = notice.inviteUrl;
  const result = url && copyResult?.url === url ? copyResult : null;
  const toneClass =
    notice.tone === "error" ? "border-destructive/40 bg-destructive/10" :
    notice.tone === "warning" ? "border-foreground bg-bib/20" :
    "border-primary/40 bg-primary/10";

  return (
    <div role={notice.tone === "error" ? "alert" : "status"} className={`min-w-0 space-y-2 rounded-xl border-2 p-3 text-sm ${toneClass}`}>
      <p>{notice.message}</p>
      {url && (
        <>
          <input
            readOnly
            value={url}
            aria-label="Link zaproszenia"
            onFocus={(event) => event.currentTarget.select()}
            className="h-11 w-full min-w-0 rounded-lg border-2 border-foreground/20 bg-background px-3 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <ActionChip
              className="min-h-10"
              onClick={async () => setCopyResult({ url, copied: await copyInviteLink(url) })}
            >
              {result?.copied ? "Skopiowano" : "Skopiuj link"}
            </ActionChip>
            {onResend && (
              <ActionChip className="min-h-10" disabled={disabled} onClick={onResend}>Wyślij ponownie</ActionChip>
            )}
          </div>
          {result && !result.copied && (
            <p className="text-xs">Przeglądarka zablokowała schowek. Zaznacz link i skopiuj go ręcznie.</p>
          )}
        </>
      )}
    </div>
  );
}
