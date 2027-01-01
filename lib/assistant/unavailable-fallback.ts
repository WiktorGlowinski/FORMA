import {
  AI_DISABLED_FALLBACK_REPLY,
} from "@/lib/assistant/consent";
import { findLocalFaqReply } from "@/lib/assistant/faq";
import type { AssistantRole } from "@/lib/assistant/app-map";
import { AI_UNAVAILABLE_FALLBACK_REPLY } from "@/lib/ai/errors";

export function createAiUnavailableReply(message: string, role: AssistantRole) {
  const faqReply = findLocalFaqReply(message, role);
  return {
    success: true as const,
    data: {
      reply: `${faqReply?.answer ?? AI_DISABLED_FALLBACK_REPLY}\n\n${AI_UNAVAILABLE_FALLBACK_REPLY}`,
      ...(faqReply?.openPage ? { openPage: faqReply.openPage } : {}),
    },
  };
}
