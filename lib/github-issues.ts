const DEFAULT_GITHUB_REPO = "WiktorGlowinski/FORMA";

export type BugReportCategory = "bug" | "suggestion" | "login";
export type BugReportPriority = "low" | "normal" | "high";

export interface CreateGitHubIssueParams {
  reportId: string;
  title: string;
  description: string;
  category: BugReportCategory;
  priority: BugReportPriority;
  reporterEmail?: string | null;
  reporterId: string;
  clubId?: string | null;
  pageUrl?: string | null;
  browserInfo?: string | null;
  screenshotUrl?: string | null;
}

export interface CreatedGitHubIssue {
  number: number;
  html_url: string;
}

export interface CreateSuggestionGitHubIssueParams {
  topic: string;
  message: string;
  senderName: string;
  senderEmail?: string | null;
  roleLabel: string;
  clubName?: string | null;
  pageUrl?: string | null;
}

const CATEGORY_META: Record<BugReportCategory, { prefix: string; label: string; githubLabel: string }> = {
  bug: { prefix: "[Błąd]", label: "Błąd", githubLabel: "bug" },
  suggestion: { prefix: "[Propozycja]", label: "Sugestia / Propozycja", githubLabel: "enhancement" },
  login: { prefix: "[Logowanie]", label: "Logowanie", githubLabel: "bug" },
};

const PRIORITY_META: Record<BugReportPriority, { label: string; githubLabel: string }> = {
  high: { label: "Wysoki", githubLabel: "priority: high" },
  normal: { label: "Normalny", githubLabel: "priority: normal" },
  low: { label: "Niski", githubLabel: "priority: low" },
};

function buildIssueBody(params: CreateGitHubIssueParams): string {
  const category = CATEGORY_META[params.category];
  const priority = PRIORITY_META[params.priority];

  const lines: string[] = [
    `## Opis zgłoszenia`,
    "",
    params.description,
    "",
    `---`,
    "",
    `### Szczegóły`,
    `- **ID zgłoszenia:** \`${params.reportId}\``,
    `- **Kategoria:** ${category.label}`,
    `- **Priorytet:** ${priority.label}`,
    `- **Zgłaszający:** ${params.reporterEmail || params.reporterId}`,
  ];

  if (params.clubId) {
    lines.push(`- **ID klubu:** \`${params.clubId}\``);
  }
  if (params.pageUrl) {
    lines.push(`- **Adres strony:** ${params.pageUrl}`);
  }
  if (params.browserInfo) {
    lines.push(`- **Przeglądarka:** \`${params.browserInfo}\``);
  }
  if (params.screenshotUrl) {
    lines.push("", `### Zrzut ekranu`, `[Otwórz zrzut ekranu](${params.screenshotUrl}) *(link tymczasowy ważny 7 dni)*`);
  }

  return lines.join("\n");
}

async function postIssue(
  repo: string,
  token: string,
  payload: { title: string; body: string; labels?: string[] }
): Promise<Response> {
  return fetch(`https://api.github.com/repos/${repo}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
}

async function submitGitHubIssue(payload: {
  title: string;
  body: string;
  labels?: string[];
}): Promise<CreatedGitHubIssue | null> {
  const token = process.env.GITHUB_ISSUES_TOKEN?.trim();
  if (!token) {
    console.warn("GITHUB_ISSUES_TOKEN is not configured; skipping GitHub issue creation.");
    return null;
  }

  const repo = (process.env.GITHUB_ISSUES_REPO || DEFAULT_GITHUB_REPO).trim();

  try {
    let response = await postIssue(repo, token, payload);

    if (!response.ok && (response.status === 422 || response.status === 403) && payload.labels?.length) {
      response = await postIssue(repo, token, { title: payload.title, body: payload.body });
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error(`GitHub issue creation failed (${response.status}):`, errorText);
      return null;
    }

    const data = (await response.json()) as { number?: number; html_url?: string };
    if (typeof data.number !== "number" || typeof data.html_url !== "string") {
      console.error("Unexpected GitHub issue response payload:", data);
      return null;
    }

    return { number: data.number, html_url: data.html_url };
  } catch (error) {
    console.error("Failed to create GitHub issue:", error);
    return null;
  }
}

/**
 * Creates a GitHub issue for a submitted bug report or suggestion.
 * Returns null without throwing if the token is missing or GitHub API fails,
 * so the report remains saved in Supabase.
 */
export async function createGitHubIssue(params: CreateGitHubIssueParams): Promise<CreatedGitHubIssue | null> {
  const category = CATEGORY_META[params.category];
  const priority = PRIORITY_META[params.priority];
  const title = `${category.prefix} ${params.title}`;
  const body = buildIssueBody(params);
  const labels = Array.from(new Set([category.githubLabel, priority.githubLabel]));

  return submitGitHubIssue({ title, body, labels });
}

/**
 * Creates a GitHub issue for a suggestion submitted via the "Propozycja" widget.
 */
export async function createSuggestionGitHubIssue(
  params: CreateSuggestionGitHubIssueParams
): Promise<CreatedGitHubIssue | null> {
  const normalized = params.message.replace(/\s+/g, " ").trim();
  const snippet = normalized.length > 70 ? `${normalized.slice(0, 67)}...` : normalized;
  const title = `[Propozycja · ${params.topic}] ${snippet}`;

  const body = [
    "## Propozycja zmiany",
    "",
    params.message,
    "",
    "---",
    "",
    "### Szczegóły",
    `- **Kategoria:** ${params.topic}`,
    `- **Od:** ${params.senderName}${params.senderEmail ? ` (${params.senderEmail})` : ""}`,
    `- **Rola:** ${params.roleLabel}`,
    `- **Klub:** ${params.clubName || "brak przypisania"}`,
    `- **Strona:** ${params.pageUrl || "nieznana"}`,
  ].join("\n");

  return submitGitHubIssue({
    title,
    body,
    labels: ["enhancement"],
  });
}
