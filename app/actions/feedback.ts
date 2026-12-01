"use server";

// Propozycje zmian i wiadomości z formularza kontaktowego panelu.
// Wiadomość trafia mailem (Brevo) bezpośrednio na skrzynkę zespołu FORMA.
// Nie zapisujemy jej w bazie: adres skrzynki jest tylko po stronie serwera.

import { getActiveStaff } from "@/lib/access";
import { escapeHtml, sendBrevoEmail } from "@/lib/brevo";
import { getErrorMessage } from "@/lib/error-message";
import { createSuggestionGitHubIssue } from "@/lib/github-issues";
import { supabaseAdmin } from "@/lib/supabase-admin";

/** Skrzynka zespołu. Można nadpisać zmienną FEEDBACK_EMAIL (np. na środowisku testowym). */
const DEFAULT_FEEDBACK_EMAIL = "forma-kontakt@outlook.com";

export type FeedbackKind = "suggestion" | "contact";

const SUGGESTION_CATEGORIES: Record<string, string> = {
  feature: "Nowa funkcja",
  improvement: "Ulepszenie istniejącej funkcji",
  design: "Wygląd i wygoda",
  other: "Inne",
};

const CONTACT_TOPICS: Record<string, string> = {
  question: "Pytanie",
  account: "Konto i dostęp",
  data: "Dane i RODO",
  cooperation: "Współpraca",
  other: "Inne",
};

const ROLE_LABELS: Record<string, string> = {
  coach: "Trener",
  coordinator: "Analityk",
  club_admin: "Administrator klubu",
  master_admin: "Master admin",
};

const MIN_LENGTH = 10;
const MAX_LENGTH = 4000;

// Prosta ochrona przed zalaniem skrzynki: maks. 5 wiadomości na 10 minut na użytkownika.
const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX = 5;
const sentLog = new Map<string, number[]>();

function isRateLimited(userId: string) {
  const now = Date.now();
  const recent = (sentLog.get(userId) || []).filter((timestamp) => timestamp > now - RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    sentLog.set(userId, recent);
    return true;
  }
  recent.push(now);
  sentLog.set(userId, recent);
  return false;
}

function feedbackRecipient() {
  return process.env.FEEDBACK_EMAIL?.trim() || DEFAULT_FEEDBACK_EMAIL;
}

function nl2br(value: string) {
  return escapeHtml(value).replace(/\r?\n/g, "<br />");
}

export async function sendFeedbackAction(
  formData: FormData
): Promise<{ success: boolean; message: string }> {
  try {
    const staff = await getActiveStaff();
    if (!staff) {
      return { success: false, message: "Zaloguj się, aby wysłać wiadomość." };
    }

    const kind = String(formData.get("kind") || "") as FeedbackKind;
    if (kind !== "suggestion" && kind !== "contact") {
      return { success: false, message: "Nieprawidłowy rodzaj wiadomości." };
    }

    const message = String(formData.get("message") || "").trim();
    if (message.length < MIN_LENGTH || message.length > MAX_LENGTH) {
      return { success: false, message: `Napisz od ${MIN_LENGTH} do ${MAX_LENGTH} znaków.` };
    }

    const topics = kind === "suggestion" ? SUGGESTION_CATEGORIES : CONTACT_TOPICS;
    const topicKey = String(formData.get("topic") || "other");
    const topic = topics[topicKey] ?? topics.other;
    const subjectLine = kind === "contact" ? String(formData.get("subject") || "").trim().slice(0, 150) : "";
    const pageUrl = String(formData.get("pageUrl") || "").slice(0, 500);

    if (isRateLimited(staff.user.id)) {
      return { success: false, message: "Wysłano już kilka wiadomości. Spróbuj ponownie za kilka minut." };
    }

    let clubName = "";
    if (staff.profile.club_id) {
      const { data: club } = await supabaseAdmin
        .from("clubs")
        .select("name")
        .eq("id", staff.profile.club_id)
        .maybeSingle();
      clubName = club?.name || "";
    }

    const senderName = staff.profile.full_name || "Użytkownik FORMA";
    const senderEmail = staff.user.email || "";
    const roleLabel = ROLE_LABELS[staff.profile.role] || staff.profile.role;
    const kindLabel = kind === "suggestion" ? "Propozycja zmiany" : "Formularz kontaktowy";
    const subject = `[FORMA] ${kindLabel}: ${subjectLine || topic}${clubName ? ` · ${clubName}` : ""}`;

    const details: Array<[string, string]> = [
      ["Rodzaj", kindLabel],
      [kind === "suggestion" ? "Kategoria" : "Temat", topic],
      ...(subjectLine ? ([["Tytuł", subjectLine]] as Array<[string, string]>) : []),
      ["Od", senderName],
      ["E-mail konta", senderEmail || "brak"],
      ["Rola", roleLabel],
      ["Klub", clubName || "brak przypisania"],
      ["Strona", pageUrl || "nieznana"],
    ];

    const htmlContent = `<!DOCTYPE html>
<html lang="pl">
  <body style="margin:0;padding:24px;background-color:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1C1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#FFFFFF;border:2px solid #1C1917;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="background-color:#133E2B;padding:18px 24px;color:#F4F1EA;font-size:18px;font-weight:900;letter-spacing:0.08em;text-transform:uppercase;">
          FORMA · ${escapeHtml(kindLabel)}
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px;">
          <table role="presentation" cellspacing="0" cellpadding="0" style="font-size:13px;line-height:1.6;color:#44403C;">
            ${details
              .map(
                ([label, value]) =>
                  `<tr><td style="padding:2px 12px 2px 0;font-weight:700;white-space:nowrap;">${escapeHtml(label)}:</td><td>${escapeHtml(value)}</td></tr>`
              )
              .join("")}
          </table>
          <hr style="border:none;border-top:1px solid #E7E5E4;margin:16px 0;" />
          <p style="margin:0;font-size:15px;line-height:1.6;color:#1C1917;">${nl2br(message)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    const textContent = [
      `FORMA · ${kindLabel}`,
      "",
      ...details.map(([label, value]) => `${label}: ${value}`),
      "",
      message,
    ].join("\n");

    await Promise.all([
      sendBrevoEmail({
        to: { email: feedbackRecipient(), name: "Zespół FORMA" },
        subject,
        htmlContent,
        textContent,
        // „Odpowiedz” w poczcie trafi od razu do autora wiadomości.
        ...(senderEmail ? { replyTo: { email: senderEmail, name: senderName } } : {}),
      }),
      ...(kind === "suggestion"
        ? [
            createSuggestionGitHubIssue({
              topic,
              message,
              senderName,
              senderEmail: senderEmail || null,
              roleLabel,
              clubName: clubName || null,
              pageUrl: pageUrl || null,
            }),
          ]
        : []),
    ]);

    return {
      success: true,
      message:
        kind === "suggestion"
          ? "Dziękujemy! Propozycja trafiła do zespołu FORMA."
          : "Dziękujemy! Wiadomość trafiła do zespołu FORMA. Odpowiemy na adres e-mail Twojego konta.",
    };
  } catch (error: unknown) {
    // Szczegóły (np. brak klucza Brevo) tylko w logach serwera, użytkownik dostaje ogólny komunikat.
    console.error("Błąd sendFeedbackAction:", getErrorMessage(error, "nieznany błąd"));
    return { success: false, message: "Nie udało się wysłać wiadomości. Spróbuj ponownie później." };
  }
}
