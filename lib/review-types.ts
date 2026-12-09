export type EvaluationComparison = {
  trainingId: string;
  primaryCoach: { id: string; name: string };
  reviewer: { id: string; name: string };
  agreementPercent: number;
  majorDisagreements: number;
  rows: Array<{
    playerId: string;
    playerName: string;
    primaryScore: "+" | "0" | "-";
    reviewScore: "+" | "0" | "-";
    level: "same" | "minor" | "major";
    primaryComment: string | null;
    reviewComment: string | null;
  }>;
};
