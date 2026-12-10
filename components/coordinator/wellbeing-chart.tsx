"use client"

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

type WellbeingPoint = {
  date: string
  mood: number | null
  enjoyment: number | null
}

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("pl-PL", {
    day: "2-digit",
    month: "2-digit",
  })
}

export function WellbeingChart({ data }: { data: WellbeingPoint[] }) {
  if (data.length === 0) {
    return <p className="mt-3 text-sm text-muted-foreground">Brak danych samopoczucia w okresie.</p>
  }

  return (
    <div className="mt-3 h-56" role="img" aria-label="Wykres nastroju i radości z treningów">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="date" tickFormatter={shortDate} fontSize={11} />
          <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} allowDecimals={false} fontSize={11} />
          <Tooltip labelFormatter={(value) => shortDate(String(value))} />
          <Line type="monotone" dataKey="mood" name="Nastrój" stroke="var(--primary)" strokeWidth={3} connectNulls />
          <Line type="monotone" dataKey="enjoyment" name="Radość" stroke="var(--score-plus)" strokeWidth={3} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
