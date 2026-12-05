"use client";

import type { SurveyVariant } from "@/lib/survey-variant";

export interface SurveyQuestionOption {
  value: number;
  label: string;
  emoji?: string;
}

export interface SurveyQuestionProps {
  variant: SurveyVariant;
  label: string;
  options: SurveyQuestionOption[];
  value: number;
  onChange: (value: number) => void;
}

export type SurveyQuestionKey =
  | "fatigue"
  | "mood"
  | "enjoyment"
  | "belonging"
  | "satisfaction";

export interface SurveyQuestionConfig {
  key: SurveyQuestionKey;
  label: string;
  options: SurveyQuestionOption[];
}

export function getSurveyQuestions(variant: SurveyVariant): SurveyQuestionConfig[] {
  if (variant === "kids_3") {
    return [
      {
        key: "fatigue",
        label: "Jak bardzo jesteś zmęczony po treningu?",
        options: [
          { value: 1, label: "Mało", emoji: "🔋" },
          { value: 3, label: "Trochę", emoji: "😅" },
          { value: 5, label: "Bardzo", emoji: "🥵" },
        ],
      },
      {
        key: "mood",
        label: "Jak się dziś czułeś na treningu?",
        options: [
          { value: 1, label: "Smutno", emoji: "😔" },
          { value: 3, label: "Tak sobie", emoji: "😐" },
          { value: 5, label: "Super", emoji: "😄" },
        ],
      },
      {
        key: "enjoyment",
        label: "Czy trening sprawił Ci radość?",
        options: [
          { value: 1, label: "Nie", emoji: "😕" },
          { value: 3, label: "Trochę", emoji: "🙂" },
          { value: 5, label: "Tak!", emoji: "🤩" },
        ],
      },
      {
        key: "belonging",
        label: "Czy czułeś się częścią drużyny?",
        options: [
          { value: 1, label: "Nie", emoji: "🙁" },
          { value: 3, label: "Trochę", emoji: "🤝" },
          { value: 5, label: "Tak!", emoji: "⚽" },
        ],
      },
    ];
  }

  if (variant === "kids_5") {
    return [
      {
        key: "fatigue",
        label: "Jak bardzo jesteś zmęczony po treningu?",
        options: [
          { value: 1, label: "Lekko", emoji: "🔋" },
          { value: 2, label: "Niewiele", emoji: "🙂" },
          { value: 3, label: "Średnio", emoji: "😅" },
          { value: 4, label: "Mocno", emoji: "💦" },
          { value: 5, label: "Maks", emoji: "🥵" },
        ],
      },
      {
        key: "mood",
        label: "Jak się dziś czułeś na treningu?",
        options: [
          { value: 1, label: "Źle", emoji: "😢" },
          { value: 2, label: "Słabo", emoji: "😕" },
          { value: 3, label: "Okej", emoji: "😐" },
          { value: 4, label: "Dobrze", emoji: "😊" },
          { value: 5, label: "Świetnie", emoji: "😄" },
        ],
      },
      {
        key: "enjoyment",
        label: "Czy trening sprawił Ci radość?",
        options: [
          { value: 1, label: "Wcale", emoji: "😞" },
          { value: 2, label: "Mało", emoji: "😕" },
          { value: 3, label: "Średnio", emoji: "🙂" },
          { value: 4, label: "Fajnie", emoji: "😁" },
          { value: 5, label: "Bardzo", emoji: "🤩" },
        ],
      },
      {
        key: "belonging",
        label: "Czy czułeś się częścią drużyny?",
        options: [
          { value: 1, label: "Wcale", emoji: "😔" },
          { value: 2, label: "Mało", emoji: "🙁" },
          { value: 3, label: "Trochę", emoji: "🙂" },
          { value: 4, label: "Dobrze", emoji: "🤝" },
          { value: 5, label: "Bardzo", emoji: "⚽" },
        ],
      },
      {
        key: "satisfaction",
        label: "Zadowolenie z treningu",
        options: [
          { value: 1, label: "Słabo", emoji: "😕" },
          { value: 2, label: "Średnio", emoji: "😐" },
          { value: 3, label: "Dobrze", emoji: "🙂" },
          { value: 4, label: "Super", emoji: "😊" },
          { value: 5, label: "Ekstra", emoji: "🌟" },
        ],
      },
    ];
  }

  return [
    {
      key: "fatigue",
      label: "Jak bardzo jesteś zmęczony po treningu?",
      options: [
        { value: 1, label: "Lekki rozruch" },
        { value: 2, label: "Małe zmęczenie" },
        { value: 3, label: "Umiarkowanie" },
        { value: 4, label: "Ciężki trening" },
        { value: 5, label: "Maksymalny wycisk" },
      ],
    },
    {
      key: "mood",
      label: "Jak się dziś czułeś na treningu?",
      options: [
        { value: 1, label: "Źle" },
        { value: 2, label: "Słabo" },
        { value: 3, label: "Przeciętnie" },
        { value: 4, label: "Dobrze" },
        { value: 5, label: "Świetnie" },
      ],
    },
    {
      key: "enjoyment",
      label: "Czy trening sprawił Ci radość?",
      options: [
        { value: 1, label: "Wcale" },
        { value: 2, label: "Mało" },
        { value: 3, label: "Średnio" },
        { value: 4, label: "Tak" },
        { value: 5, label: "Bardzo" },
      ],
    },
    {
      key: "belonging",
      label: "Czy czułeś się częścią drużyny?",
      options: [
        { value: 1, label: "Wcale" },
        { value: 2, label: "Mało" },
        { value: 3, label: "Średnio" },
        { value: 4, label: "Tak" },
        { value: 5, label: "Bardzo" },
      ],
    },
    {
      key: "satisfaction",
      label: "Zadowolenie z treningu",
      options: [
        { value: 1, label: "Słabo" },
        { value: 2, label: "Średnio" },
        { value: 3, label: "W porządku" },
        { value: 4, label: "Dobrze" },
        { value: 5, label: "Super jednostka" },
      ],
    },
  ];
}

export function SurveyQuestion({
  variant,
  label,
  options,
  value,
  onChange,
}: SurveyQuestionProps) {
  if (variant === "standard") {
    const lowLabel = options[0]?.label ?? "";
    const highLabel = options[options.length - 1]?.label ?? "";

    return (
      <div>
        <div className="flex justify-between items-baseline mb-2">
          <label className="text-xs font-black uppercase tracking-wider text-stone-700">
            {label}
          </label>
          <span className="text-xs font-black px-2 py-0.5 bg-stone-100 text-stone-800 rounded">
            {value} / 5
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {options.map((option) => (
            <button
              type="button"
              key={option.value}
              onClick={() => onChange(option.value)}
              aria-pressed={value === option.value}
              aria-label={`${label}: ${option.value} — ${option.label}`}
              className={`py-3.5 rounded-xl text-sm font-black transition-all ${
                value === option.value
                  ? "bg-primary text-primary-foreground shadow-md scale-[1.02] ring-2 ring-primary/30"
                  : "bg-[#FAF9F5] text-stone-700 border border-stone-200 hover:bg-stone-100"
              }`}
            >
              {option.value}
            </button>
          ))}
        </div>
        <div className="flex justify-between text-[10px] font-bold text-stone-400 mt-1.5 px-0.5">
          <span>{lowLabel}</span>
          <span>{highLabel}</span>
        </div>
      </div>
    );
  }

  const colsClass = variant === "kids_3" ? "grid-cols-3 gap-2.5" : "grid-cols-5 gap-1.5 sm:gap-2";

  return (
    <div>
      <label className="text-xs font-black uppercase tracking-wider text-stone-700 block mb-2">
        {label}
      </label>
      <div className={`grid ${colsClass}`}>
        {options.map((option) => {
          const isSelected = value === option.value;
          return (
            <button
              type="button"
              key={option.value}
              onClick={() => onChange(option.value)}
              aria-pressed={isSelected}
              aria-label={`${label}: ${option.label}`}
              className={`min-h-[64px] py-2.5 px-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition-all ${
                isSelected
                  ? "bg-primary text-primary-foreground shadow-md ring-2 ring-primary ring-offset-1 font-black scale-[1.02]"
                  : "bg-[#FAF9F5] text-stone-800 border-2 border-stone-200 hover:bg-stone-100 font-bold"
              }`}
            >
              {option.emoji && (
                <span className="text-2xl leading-none" aria-hidden="true">
                  {option.emoji}
                </span>
              )}
              <span className="text-[11px] leading-tight text-center break-words">
                {option.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
