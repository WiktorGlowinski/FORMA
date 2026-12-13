import Link from 'next/link'
import { connection } from 'next/server'
import { getEvaluationComparisonAction } from '@/app/actions/reviews'
import { EvaluationComparisonView } from '@/components/reviews/evaluation-comparison'

export const instant = false

export const metadata = {
  title: 'Porównanie ocen trenerów | FORMA',
}

export default async function CoordinatorComparisonPage({
  params,
}: PageProps<'/koordynator/trening/[trainingId]/porownanie'>) {
  await connection()
  const { trainingId } = await params
  const result = await getEvaluationComparisonAction(trainingId)

  if (!result.success || !result.data || !result.training) {
    return (
      <section role="alert" className="mx-auto max-w-lg space-y-4 py-8">
        <Link
          href={`/koordynator/trening/${trainingId}`}
          className="text-sm font-semibold underline underline-offset-4"
        >
          ← Wróć do treningu
        </Link>
        <div className="rounded-2xl border-2 border-amber-500/40 bg-amber-500/10 p-6 text-center">
          <h1 className="font-heading text-xl uppercase">Porównanie niedostępne</h1>
          <p className="mt-2 text-sm text-muted-foreground">{result.error || 'Brak danych do porównania.'}</p>
        </div>
      </section>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <Link
        href={`/koordynator/trening/${trainingId}`}
        className="text-sm font-semibold underline underline-offset-4"
      >
        ← Wróć do treningu
      </Link>
      <EvaluationComparisonView comparison={result.data} training={result.training} />
    </div>
  )
}
