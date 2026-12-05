export type SurveyVariant = "kids_3" | "kids_5" | "standard";
export type SurveyVariantMode = "auto" | "kids" | "standard";

function computeAgeOnDate(
  birthDate: string | null,
  birthYear: number,
  trainingDate: string
): number {
  const [tYearStr, tMonthStr, tDayStr] = trainingDate.split("-");
  const trainingYear = Number(tYearStr);

  if (!birthDate) {
    return trainingYear - birthYear;
  }

  const [bYearStr, bMonthStr, bDayStr] = birthDate.split("-");
  const bYear = Number(bYearStr);
  const bMonth = Number(bMonthStr);
  const bDay = Number(bDayStr);
  const tMonth = Number(tMonthStr);
  const tDay = Number(tDayStr);

  if (
    !Number.isFinite(bYear) ||
    !Number.isFinite(bMonth) ||
    !Number.isFinite(bDay) ||
    !Number.isFinite(tMonth) ||
    !Number.isFinite(tDay)
  ) {
    return trainingYear - birthYear;
  }

  let age = trainingYear - bYear;
  if (tMonth < bMonth || (tMonth === bMonth && tDay < bDay)) {
    age -= 1;
  }
  return age;
}

/**
 * Dobiera wersję ankiety samopoczucia na dzień treningu.
 * Granice wiekowe wynikają z badań nad dziecięcą skalą OMNI-RPE
 * (trafność ocen rośnie z wiekiem, u dzieci 6–8 lat jest umiarkowana).
 * Trener może je nadpisać ustawieniem drużyny.
 */
export function resolveSurveyVariant(input: {
  birthDate: string | null;
  birthYear: number;
  trainingDate: string;
  teamMode: SurveyVariantMode;
}): SurveyVariant {
  if (input.teamMode === "standard") {
    return "standard";
  }

  const age = computeAgeOnDate(input.birthDate, input.birthYear, input.trainingDate);

  if (input.teamMode === "kids") {
    return age <= 9 ? "kids_3" : "kids_5";
  }

  if (age <= 9) {
    return "kids_3";
  }
  if (age <= 12) {
    return "kids_5";
  }
  return "standard";
}
