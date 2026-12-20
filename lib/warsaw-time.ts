const WARSAW_TIME_ZONE = "Europe/Warsaw";
const HOUR_MS = 60 * 60 * 1000;

type WallClockParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const wallClockFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: WARSAW_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function getWallClockParts(instant: Date): WallClockParts {
  const parts = wallClockFormatter.formatToParts(instant);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.get("year")),
    month: Number(values.get("month")),
    day: Number(values.get("day")),
    hour: Number(values.get("hour")),
    minute: Number(values.get("minute")),
    second: Number(values.get("second")),
  };
}

function wallClockMilliseconds(parts: WallClockParts): number {
  return Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
}

function parseLocalDateTime(date: string, time: string): {
  parts: WallClockParts;
  milliseconds: number;
} {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute, secondsText] = time.split(":");
  const [seconds, fraction = ""] = (secondsText ?? "0").split(".");
  const milliseconds = Number(fraction.padEnd(3, "0").slice(0, 3) || 0);

  return {
    parts: {
      year,
      month,
      day,
      hour: Number(hour),
      minute: Number(minute),
      second: Number(seconds),
    },
    milliseconds,
  };
}

function warsawLocalDateTimeToInstant(date: string, time: string): Date {
  const local = parseLocalDateTime(date, time);
  const localSeconds = wallClockMilliseconds(local.parts);
  const localMilliseconds = localSeconds + local.milliseconds;
  const offsets = new Set<number>();

  for (const delta of [-36, -24, -12, 0, 12, 24, 36]) {
    const sample = Math.floor((localMilliseconds + delta * HOUR_MS) / 1000) * 1000;
    offsets.add(wallClockMilliseconds(getWallClockParts(new Date(sample))) - sample);
  }

  const matches: number[] = [];
  let closestAfter: { instant: number; difference: number } | undefined;
  let closest: { instant: number; difference: number } | undefined;

  for (const offset of offsets) {
    const instant = localMilliseconds - offset;
    const representedLocalTime = wallClockMilliseconds(getWallClockParts(new Date(instant)));
    const difference = representedLocalTime - localSeconds;

    if (difference === 0) matches.push(instant);
    if (difference >= 0 && (!closestAfter || difference < closestAfter.difference)) {
      closestAfter = { instant, difference };
    }
    if (!closest || Math.abs(difference) < closest.difference) {
      closest = { instant, difference: Math.abs(difference) };
    }
  }

  if (matches.length > 0) return new Date(Math.max(...matches));
  return new Date((closestAfter ?? closest)?.instant ?? localMilliseconds);
}

export function getWarsawDateString(instant: Date): string {
  const { year, month, day } = getWallClockParts(instant);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function hasTrainingEndedInWarsaw(
  date: string,
  startTime: string,
  endTime: string | null,
  now: Date,
): boolean {
  return warsawLocalDateTimeToInstant(date, endTime ?? startTime).getTime() < now.getTime();
}
