import "server-only";

export interface BrevoRecipient {
  email: string;
  name?: string;
}

export interface SendBrevoEmailOptions {
  to: BrevoRecipient | BrevoRecipient[];
  subject: string;
  htmlContent: string;
  textContent?: string;
  replyTo?: BrevoRecipient;
}

function getBrevoConfig() {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  const senderName = process.env.BREVO_SENDER_NAME?.trim() || "FORMA";

  if (!apiKey) {
    throw new Error("Brak zmiennej środowiskowej BREVO_API_KEY.");
  }

  if (!senderEmail) {
    throw new Error(
      "Brak zmiennej środowiskowej BREVO_SENDER_EMAIL (zweryfikowany nadawca w Brevo)."
    );
  }

  return { apiKey, senderEmail, senderName };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Wysyła wiadomość transakcyjną przez API Brevo v3.
 */
export async function sendBrevoEmail(options: SendBrevoEmailOptions): Promise<{
  messageId?: string;
}> {
  const { apiKey, senderEmail, senderName } = getBrevoConfig();
  const recipients = Array.isArray(options.to) ? options.to : [options.to];

  if (recipients.length === 0) {
    throw new Error("Brak odbiorców wiadomości e-mail.");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: senderName,
        email: senderEmail,
      },
      to: recipients.map((recipient) =>
        recipient.name
          ? { email: recipient.email, name: recipient.name }
          : { email: recipient.email }
      ),
      subject: options.subject,
      htmlContent: options.htmlContent,
      ...(options.textContent ? { textContent: options.textContent } : {}),
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    let errorDetail = `HTTP ${response.status}`;
    try {
      const errorBody = (await response.json()) as {
        message?: string;
        code?: string;
      };
      if (errorBody?.message) {
        errorDetail = errorBody.code
          ? `${errorBody.code}: ${errorBody.message}`
          : errorBody.message;
      }
    } catch {
      // Ignorujemy błąd parsowania JSON przy błędzie HTTP
    }
    throw new Error(`Błąd wysyłki e-mail przez Brevo (${errorDetail}).`);
  }

  const data = (await response.json()) as { messageId?: string };
  return { messageId: data.messageId };
}

/**
 * Wysyła zaproszenie do założenia hasła i aktywacji konta sztabowego przez e-mail.
 */
export async function sendStaffInviteEmail(params: {
  to: string;
  fullName: string;
  clubName: string;
  roleLabel: string;
  inviteUrl: string;
  /** Kto zaprasza; domyślnie administrator klubu. */
  invitedBy?: "club" | "platform";
  /** Np. „1 godzinę”. Bez wartości wiadomość nie podaje ważności linku. */
  validityLabel?: string;
}) {
  const safeUrl = escapeHtml(params.inviteUrl);
  const safeName = escapeHtml(params.fullName);
  const safeClub = escapeHtml(params.clubName);
  const safeRole = escapeHtml(params.roleLabel);
  const fromPlatform = params.invitedBy === "platform";
  const introHtml = fromPlatform
    ? `Klub <strong>${safeClub}</strong> ma już swoje miejsce w aplikacji FORMA, a Ty masz w nim rolę: <strong>${safeRole}</strong>.`
    : `Administrator klubu zaprosił Cię do aplikacji FORMA w roli: <strong>${safeRole}</strong>.`;
  const introText = fromPlatform
    ? `Klub ${params.clubName} ma już swoje miejsce w aplikacji FORMA, a Ty masz w nim rolę: ${params.roleLabel}.`
    : `Administrator klubu ${params.clubName} zaprosił Cię do aplikacji FORMA w roli: ${params.roleLabel}.`;
  const validityText = params.validityLabel
    ? `Link jest ważny przez ${params.validityLabel}. Jeśli wygaśnie, poproś o nowe zaproszenie.`
    : null;
  const validityHtml = validityText
    ? `
                <p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:#44403C;">
                  ${escapeHtml(validityText)}
                </p>`
    : "";

  const htmlContent = `<!DOCTYPE html>
<html lang="pl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Zaproszenie do FORMY</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1C1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border:2px solid #1C1917;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:#133E2B;padding:24px 28px;">
                <span style="font-size:22px;font-weight:900;letter-spacing:0.08em;color:#F4F1EA;text-transform:uppercase;">
                  FORMA
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:22px;font-weight:800;color:#1C1917;">
                  Zaproszenie do klubu ${safeClub}
                </h1>
                <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#44403C;">
                  Cześć ${safeName}! ${introHtml} Kliknij poniższy przycisk, aby ustawić swoje hasło i aktywować konto:
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                  <tr>
                    <td style="border-radius:10px;background-color:#133E2B;">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:0.04em;text-transform:uppercase;">
                        Ustaw hasło i dołącz
                      </a>
                    </td>
                  </tr>
                </table>${validityHtml}
                <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#78716C;">
                  Jeśli przycisk nie działa, skopiuj i wklej ten adres w przeglądarce:
                </p>
                <p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all;color:#133E2B;">
                  <a href="${safeUrl}" style="color:#133E2B;">${safeUrl}</a>
                </p>
                <hr style="border:none;border-top:1px solid #E7E5E4;margin:20px 0;" />
                <p style="margin:0;font-size:12px;line-height:1.5;color:#78716C;">
                  Jeśli nie spodziewałeś się tego zaproszenia, zignoruj tę wiadomość.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textContent = [
    `Cześć ${params.fullName}!`,
    "",
    introText,
    "Ustaw swoje hasło i aktywuj konto, otwierając poniższy link:",
    params.inviteUrl,
    ...(validityText ? [validityText] : []),
    "",
    "Jeśli nie spodziewałeś się tego zaproszenia, zignoruj tę wiadomość.",
  ].join("\n");

  return sendBrevoEmail({
    to: { email: params.to, name: params.fullName },
    subject: `Zaproszenie do FORMY — ${params.clubName}`,
    htmlContent,
    textContent,
  });
}

/**
 * Wysyła wiadomość z linkiem do resetu hasła.
 */
export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
}) {
  const safeUrl = escapeHtml(params.resetUrl);

  const htmlContent = `<!DOCTYPE html>
<html lang="pl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Reset hasła — FORMA</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F4F1EA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1C1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border:2px solid #1C1917;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:#133E2B;padding:24px 28px;">
                <span style="font-size:22px;font-weight:900;letter-spacing:0.08em;color:#F4F1EA;text-transform:uppercase;">
                  FORMA
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:22px;font-weight:800;color:#1C1917;">
                  Resetowanie hasła
                </h1>
                <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#44403C;">
                  Otrzymaliśmy prośbę o ustawienie nowego hasła do Twojego konta w aplikacji FORMA. Kliknij poniższy przycisk, aby przejść do formularza zmiany hasła:
                </p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                  <tr>
                    <td style="border-radius:10px;background-color:#133E2B;">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;letter-spacing:0.04em;text-transform:uppercase;">
                        Ustaw nowe hasło
                      </a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#78716C;">
                  Jeśli przycisk nie działa, skopiuj i wklej ten adres w przeglądarce:
                </p>
                <p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all;color:#133E2B;">
                  <a href="${safeUrl}" style="color:#133E2B;">${safeUrl}</a>
                </p>
                <hr style="border:none;border-top:1px solid #E7E5E4;margin:20px 0;" />
                <p style="margin:0;font-size:12px;line-height:1.5;color:#78716C;">
                  Jeśli nie prosiłeś o zmianę hasła, zignoruj tę wiadomość — Twoje obecne hasło pozostanie bez zmian.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textContent = [
    "FORMA — Resetowanie hasła",
    "",
    "Otrzymaliśmy prośbę o ustawienie nowego hasła do Twojego konta.",
    `Otwórz poniższy link, aby ustawić nowe hasło:\n${params.resetUrl}`,
    "",
    "Jeśli nie prosiłeś o zmianę hasła, zignoruj tę wiadomość.",
  ].join("\n");

  return sendBrevoEmail({
    to: { email: params.to },
    subject: "Reset hasła w aplikacji FORMA",
    htmlContent,
    textContent,
  });
}
