"use client";

import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface WellbeingChartPoint {
  date: string;
  zmeczenie: number | null;
  zadowolenie: number | null;
  nastroj: number | null;
  radosc: number | null;
  przynaleznosc: number | null;
}

const WELLBEING_SERIES = [
  { key: "zmeczenie", name: "Zmęczenie", color: "#f97316" },
  { key: "zadowolenie", name: "Zadowolenie", color: "#a855f7" },
  { key: "nastroj", name: "Nastrój", color: "#0ea5e9" },
  { key: "przynaleznosc", name: "Przynależność", color: "#f59e0b" },
  { key: "radosc", name: "Radość", color: "#10b981" },
] as const;

interface WellbeingLineChartProps {
  data: WellbeingChartPoint[];
  isTouchDevice?: boolean;
  className?: string;
}

/**
 * Responsywny wykres samopoczucia (skala 1–5) z obsługą tapnięcia na mobile
 * i oddzielną legendą pod spodem, aby etykiety nie nachodziły na osie.
 */
export function WellbeingLineChart({ data, isTouchDevice, className }: WellbeingLineChartProps) {
  const [detectedTouch, setDetectedTouch] = useState(false);

  useEffect(() => {
    if (isTouchDevice !== undefined) return;
    const mediaQuery = window.matchMedia("(hover: none)");
    const updateTouch = () => setDetectedTouch(mediaQuery.matches);
    updateTouch();
    mediaQuery.addEventListener("change", updateTouch);
    return () => mediaQuery.removeEventListener("change", updateTouch);
  }, [isTouchDevice]);

  const tooltipTrigger = (isTouchDevice ?? detectedTouch) ? "click" : "hover";

  return (
    <div className={className}>
      <div className="h-56 w-full sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              dataKey="date"
              fontSize={11}
              minTickGap={24}
              tickMargin={8}
              padding={{ left: 8, right: 8 }}
              tick={{ fill: "var(--muted-foreground)" }}
            />
            <YAxis
              domain={[1, 5]}
              ticks={[1, 2, 3, 4, 5]}
              width={28}
              tickMargin={6}
              fontSize={11}
              tick={{ fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              trigger={tooltipTrigger}
              contentStyle={{
                backgroundColor: "var(--card)",
                borderColor: "var(--border)",
                borderRadius: "0.75rem",
                color: "var(--foreground)",
                fontSize: "12px",
              }}
            />
            {WELLBEING_SERIES.map((series) => (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.name}
                stroke={series.color}
                strokeWidth={2}
                dot={{ r: 3 }}
                activeDot={{ r: 6 }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {WELLBEING_SERIES.map((series) => (
          <li key={series.key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: series.color }}
            />
            <span>{series.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
