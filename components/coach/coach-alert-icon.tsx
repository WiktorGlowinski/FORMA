import { Flame, HeartPulse, MessageCircleHeart, TrendingDown, TrendingUp } from "lucide-react";
import type { CoachAlertItem } from "@/app/actions/coach";
import { cn } from "@/lib/utils";

export function CoachAlertIcon({
  type,
  className,
}: {
  type: CoachAlertItem["type"];
  className?: string;
}) {
  switch (type) {
    case "injury":
      return <HeartPulse className={cn("size-3.5 shrink-0", className)} aria-hidden="true" />;
    case "high_fatigue":
      return <Flame className={cn("size-3.5 shrink-0", className)} aria-hidden="true" />;
    case "low_mood":
      return <MessageCircleHeart className={cn("size-3.5 shrink-0", className)} aria-hidden="true" />;
    case "positive_streak":
      return <TrendingUp className={cn("size-3.5 shrink-0", className)} aria-hidden="true" />;
    case "negative_streak":
    default:
      return <TrendingDown className={cn("size-3.5 shrink-0", className)} aria-hidden="true" />;
  }
}
