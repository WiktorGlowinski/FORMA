export function hasLowMoodInRecentSurveys<T extends { mood: number | null }>(
  surveys: readonly T[]
) {
  return surveys
    .slice(0, 3)
    .filter((survey) => survey.mood != null && survey.mood <= 2)
    .length >= 2
}
