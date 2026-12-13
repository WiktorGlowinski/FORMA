import type { EvaluationComparison } from "@/lib/review-types"
import type { EvaluationScore } from "@/components/coach/data"

type PrimaryEvaluation = {
  player_id: string
  score: string | null
  comment: string | null
  players:
    | { first_name: string; last_name: string }
    | Array<{ first_name: string; last_name: string }>
    | null
}

type ReviewerEvaluation = {
  player_id: string
  score: string
  comment: string | null
}

function isEvaluationScore(value: string | null): value is EvaluationScore {
  return value === "+" || value === "0" || value === "-"
}

export function buildEvaluationComparison(
  trainingId: string,
  primaryCoachId: string,
  reviewerId: string,
  primaryCoachName: string | null,
  reviewerName: string | null,
  primaryEvaluations: readonly PrimaryEvaluation[],
  reviewerEvaluations: readonly ReviewerEvaluation[]
): EvaluationComparison {
  const reviewByPlayer = new Map(reviewerEvaluations.map((evaluation) => [evaluation.player_id, evaluation]))
  const rows: EvaluationComparison["rows"] = []

  for (const evaluation of primaryEvaluations) {
    const review = reviewByPlayer.get(evaluation.player_id)
    if (!review || !isEvaluationScore(evaluation.score) || !isEvaluationScore(review.score)) continue

    const player = Array.isArray(evaluation.players) ? evaluation.players[0] : evaluation.players
    if (!player) continue

    const primaryScore = evaluation.score
    const reviewScore = review.score
    const level = primaryScore === reviewScore
      ? "same"
      : (primaryScore === "+" && reviewScore === "-") || (primaryScore === "-" && reviewScore === "+")
        ? "major"
        : "minor"

    rows.push({
      playerId: evaluation.player_id,
      playerName: `${player.first_name} ${player.last_name}`,
      primaryScore,
      reviewScore,
      level,
      primaryComment: evaluation.comment,
      reviewComment: review.comment,
    })
  }

  const levelOrder = { major: 0, minor: 1, same: 2 }
  rows.sort((a, b) => {
    const difference = levelOrder[a.level] - levelOrder[b.level]
    return difference !== 0 ? difference : a.playerName.localeCompare(b.playerName, "pl")
  })

  const sameCount = rows.filter((row) => row.level === "same").length
  return {
    trainingId,
    primaryCoach: {
      id: primaryCoachId,
      name: primaryCoachName || "Trener prowadzący",
    },
    reviewer: {
      id: reviewerId,
      name: reviewerName || "Drugi trener",
    },
    agreementPercent: rows.length > 0 ? Math.round((sameCount / rows.length) * 100) : 0,
    majorDisagreements: rows.filter((row) => row.level === "major").length,
    rows,
  }
}
