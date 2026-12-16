"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CoachAnalyticsData, CoachRpePeriod } from "@/app/actions/coach";
import { AlertCircle, ClipboardCheck, Gauge, Smile } from "lucide-react";

const statusStyles = {
  ready: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700",
  warning: "border-amber-500/40 bg-amber-500/10 text-amber-700",
  danger: "border-red-500/40 bg-red-500/10 text-red-700",
  no_data: "border-foreground/15 bg-muted/40 text-muted-foreground",
  not_applicable: "border-foreground/15 bg-muted/40 text-muted-foreground",
};

const statusLabels = {
  ready: "Gotowy",
  warning: "Uwaga",
  danger: "Zagrożenie",
  no_data: "Brak danych",
  not_applicable: "Nie dotyczy",
};

const RPE_PERIOD_OPTIONS: CoachRpePeriod[] = [7, 14, 30];

function isCoachRpePeriod(value: number): value is CoachRpePeriod {
  return value === 7 || value === 14 || value === 30;
}

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("pl-PL", { day: "2-digit", month: "2-digit" });
}

export function TeamAnalytics({ data }: { data: CoachAnalyticsData }) {
  const [rpePeriodDays, setRpePeriodDays] = useState<CoachRpePeriod>(7);
  const lockerStatuses = data.lockerStatusesByPeriod[rpePeriodDays];
  const planData = data.planVsReality.plannedRpe != null && data.planVsReality.actualRpe != null
    ? [
        { name: "Plan trenera", value: data.planVsReality.plannedRpe },
        { name: "Odczute RPE", value: data.planVsReality.actualRpe },
      ]
    : [];

  const wellbeingChartData = data.wellbeingTrend
    .filter((item) =>
      item.fatigue != null ||
      item.satisfaction != null ||
      item.mood != null ||
      item.enjoyment != null ||
      item.belonging != null
    )
    .map((item) => ({
      date: shortDate(item.date),
      zmeczenie: item.fatigue,
      zadowolenie: item.satisfaction,
      nastroj: item.mood,
      radosc: item.enjoyment,
      przynaleznosc: item.belonging,
    }));

  const teamWellbeing = data.teamWellbeing ?? {
    avgFatigue: null,
    avgSatisfaction: null,
    avgMood: null,
    avgEnjoyment: null,
    avgBelonging: null,
    responseCounts: {
      fatigue: 0,
      satisfaction: 0,
      mood: 0,
      enjoyment: 0,
      belonging: 0,
    },
    surveyCount: data.surveyCompletion.completed,
  };
  const wellbeingMetrics = [
    { label: "Zmęczenie", value: teamWellbeing.avgFatigue, responses: teamWellbeing.responseCounts.fatigue },
    { label: "Zadowolenie", value: teamWellbeing.avgSatisfaction, responses: teamWellbeing.responseCounts.satisfaction },
    { label: "Nastrój", value: teamWellbeing.avgMood, responses: teamWellbeing.responseCounts.mood },
    { label: "Radość", value: teamWellbeing.avgEnjoyment, responses: teamWellbeing.responseCounts.enjoyment },
    { label: "Przynależność", value: teamWellbeing.avgBelonging, responses: teamWellbeing.responseCounts.belonging },
  ];

  return (
    <div className="space-y-6 pb-16">
      <header className="border-b-2 border-foreground/15 pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Panel szkoleniowy</p>
        <h1 className="mt-1 font-heading text-4xl uppercase tracking-tight">Analiza na dziś</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {data.teams.map((team) => team.name).join(", ") || "Brak przypisanych zespołów"}
        </p>
      </header>

      <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Gauge className="size-4 text-primary" />
              <h2 className="font-heading text-xl uppercase">Sygnalizator szatniowy</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              RPE z ostatnich {rpePeriodDays} dni; ACWR względem średniej z 30 dni.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground">
            <span>Okres</span>
            <select
              aria-label="Zakres danych RPE i ACWR"
              value={rpePeriodDays}
              onChange={(event) => {
                const nextPeriod = Number(event.currentTarget.value);
                if (isCoachRpePeriod(nextPeriod)) setRpePeriodDays(nextPeriod);
              }}
              className="h-10 rounded-lg border border-foreground/20 bg-background px-3 text-sm font-semibold text-foreground"
            >
              {RPE_PERIOD_OPTIONS.map((days) => (
                <option key={days} value={days}>{days} dni</option>
              ))}
            </select>
          </label>
        </div>
        {lockerStatuses.length === 0 ? (
          <p className="mt-5 text-sm text-muted-foreground">Brak aktywnych zawodników lub ankiet RPE.</p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {lockerStatuses.map((player) => (
              <Link
                key={player.playerId}
                href={`/trener/zawodnicy/${player.playerId}`}
                className={`rounded-xl border-2 p-3 transition hover:border-foreground/60 ${statusStyles[player.status]}`}
              >
                <p className="truncate text-sm font-bold">{player.playerName}</p>
                <p className="mt-2 text-xs font-black uppercase">{statusLabels[player.status]}</p>
                {player.isKids3Only ? (
                  <p className="mt-1 font-mono text-[10px]">
                    RPE {player.recentRpe ?? "—"} · ACWR niewyliczany dla ankiety 3-stopniowej
                    <span className="mt-1 block text-muted-foreground">
                      {player.rpeReadings} {player.rpeReadings === 1 ? "odczyt" : "odczytów"} w zakresie
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 font-mono text-[10px]">
                    ACWR {player.acwr ?? "—"} · RPE {player.recentRpe ?? "—"}
                    <span className="mt-1 block text-muted-foreground">
                      {player.rpeReadings} {player.rpeReadings === 1 ? "odczyt" : "odczytów"} w zakresie
                    </span>
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Smile className="size-4 text-primary" />
          <h2 className="font-heading text-xl uppercase">Samopoczucie zespołu</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Średnie odpowiedzi z ostatnich 30 dni (skala 1–5)
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {wellbeingMetrics.map((metric) => (
            <div key={metric.label} className="rounded-xl border border-foreground/15 bg-background p-3">
              <p className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
                {metric.label}
              </p>
              <p className="mt-1 font-heading text-2xl font-black">
                {metric.value != null ? `${metric.value}/5` : "—"}
              </p>
              <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                {metric.responses} {metric.responses === 1 ? "odpowiedź" : "odpowiedzi"}
              </p>
            </div>
          ))}
        </div>

        {wellbeingChartData.length > 0 ? (
          <div className="mt-5 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={wellbeingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" fontSize={11} />
                <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} fontSize={11} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="zmeczenie"
                  name="Zmęczenie"
                  stroke="#f97316"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="zadowolenie"
                  name="Zadowolenie"
                  stroke="#a855f7"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="nastroj"
                  name="Nastrój"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="przynaleznosc"
                  name="Przynależność"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="radosc"
                  name="Radość"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            Brak wypełnionych ankiet samopoczucia w tym okresie.
          </p>
        )}

        <p className="mt-3 font-mono text-xs text-muted-foreground">
          Na podstawie {teamWellbeing.surveyCount} ankiet
        </p>
      </section>

      <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Gauge className="size-4 text-primary" />
          <h2 className="font-heading text-xl uppercase">Plan vs Realia</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Ostatnia jednostka {data.planVsReality.date ? shortDate(data.planVsReality.date) : "—"}
        </p>
        {planData.length === 0 ? (
          <p className="mt-5 text-sm text-muted-foreground">Brak planowanego lub odczutego RPE dla ostatniej jednostki.</p>
        ) : (
          <>
            <div className="mt-5 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={planData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis type="number" domain={[0, 5]} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={100} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="value" fill="var(--score-plus)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="text-center text-sm font-bold">
              Delta: {data.planVsReality.delta != null ? `${data.planVsReality.delta > 0 ? "+" : ""}${data.planVsReality.delta}` : "—"}
            </p>
          </>
        )}
      </section>

      <section className="rounded-2xl border-2 border-foreground/20 bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="size-4 text-primary" />
          <h2 className="font-heading text-xl uppercase">Status wypełnienia ankiet</h2>
        </div>
        <div className="mt-5 flex items-center gap-4">
          <p className="font-heading text-5xl">{data.surveyCompletion.completed}/{data.surveyCompletion.issued}</p>
          <div className="flex-1">
            <div className="h-4 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${data.surveyCompletion.rate}%` }} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{data.surveyCompletion.rate}% ankiet wypełnionych</p>
          </div>
        </div>
        {data.surveyCompletion.completed < data.surveyCompletion.issued && (
          <p className="mt-4 flex items-center gap-2 text-sm font-bold text-amber-700">
            <AlertCircle className="size-4" /> Wyślij przypomnienie o brakujących ankietach.
          </p>
        )}
      </section>
    </div>
  );
}
