import Link from 'next/link'
import { connection } from 'next/server'
import {
  getCoordinatorDashboardAction,
  getCoordinatorReviewSummaryAction,
} from '@/app/actions/teams'
import { CoordinatorTeamForm } from './team-form'
import { AbsenceReasonFilter, type AbsenceReason } from './absence-reason-filter'
import { WellbeingChart } from '@/components/coordinator/wellbeing-chart'

export const instant = false

export const metadata = {
  title: 'Panel koordynatora | FORMA',
}

function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('pl-PL')
}

function formatRate(value: number | null) {
  return value == null ? 'Brak danych' : `${value}%`
}

function formatAbsenceShare(
  count: number,
  reasons: { injury: number; sick: number; excused: number; unexcused: number }
) {
  const total = reasons.injury + reasons.sick + reasons.excused + reasons.unexcused
  const share = total > 0 ? ` (${Math.round((count / total) * 100)}%)` : ''
  return `${count}${share}`
}

const filterLabelClassName = 'min-w-0 space-y-1 text-xs font-bold uppercase text-muted-foreground'
const filterControlClassName = 'block h-auto min-h-10 w-full min-w-0 max-w-full rounded-lg border border-foreground/20 bg-background px-2 py-2 text-sm leading-normal text-foreground'
const absenceReasonValues = ['injury', 'sick', 'excused', 'unexcused'] as const

export default async function CoordinatorPage(props: PageProps<'/koordynator'>) {
  await connection()
  const query = await props.searchParams
  const attendance: 'present' | 'absent' | undefined =
    query.attendance === 'present' || query.attendance === 'absent'
    ? query.attendance
    : undefined
  const absenceValues = Array.isArray(query.absence)
    ? query.absence
    : typeof query.absence === 'string'
      ? [query.absence]
      : []
  const absenceReasons = absenceValues.filter(
    (value): value is AbsenceReason => absenceReasonValues.some((option) => option === value)
  )
  const filters = {
    startDate: typeof query.start === 'string' ? query.start : undefined,
    endDate: typeof query.end === 'string' ? query.end : undefined,
    teamId: typeof query.team === 'string' ? query.team : undefined,
    playerId: typeof query.player === 'string' ? query.player : undefined,
    coachId: typeof query.coach === 'string' ? query.coach : undefined,
    attendance,
    absenceReasons: absenceReasons.length > 0 ? absenceReasons : undefined,
    score: ['+', '0', '-'].includes(String(query.score))
      ? query.score as '+' | '0' | '-'
      : undefined,
  }
  const result = await getCoordinatorDashboardAction(filters)

  if (!result.success) {
    return (
      <div className="space-y-6">
        <header className="border-b-2 border-foreground/15 pb-5">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Panel koordynatora</p>
          <h1 className="mt-1 font-heading text-4xl uppercase">Filtry raportu</h1>
        </header>
        <form action="/koordynator" className="grid max-w-2xl grid-cols-1 gap-4 rounded-2xl border-2 border-foreground/15 bg-card p-5 sm:grid-cols-2">
          <label className={filterLabelClassName}>
            Okres od
            <input
              name="start"
              type="date"
              max="9999-12-31"
              defaultValue={filters.startDate || ''}
              aria-invalid={result.fieldError === 'startDate'}
              aria-describedby={result.fieldError === 'startDate' ? 'start-date-error' : undefined}
              className={`${filterControlClassName} aria-[invalid=true]:border-destructive`}
            />
            {result.fieldError === 'startDate' && (
              <span id="start-date-error" role="alert" className="block normal-case tracking-normal text-destructive">
                {result.error}
              </span>
            )}
          </label>
          <label className={filterLabelClassName}>
            Okres do
            <input
              name="end"
              type="date"
              max="9999-12-31"
              defaultValue={filters.endDate || ''}
              aria-invalid={result.fieldError === 'endDate'}
              aria-describedby={result.fieldError === 'endDate' ? 'end-date-error' : undefined}
              className={`${filterControlClassName} aria-[invalid=true]:border-destructive`}
            />
            {result.fieldError === 'endDate' && (
              <span id="end-date-error" role="alert" className="block normal-case tracking-normal text-destructive">
                {result.error}
              </span>
            )}
          </label>
          {!result.fieldError && (
            <p role="alert" className="sm:col-span-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {result.error}
            </p>
          )}
          <button type="submit" className="h-10 rounded-lg border-2 border-foreground bg-primary px-5 text-xs font-bold uppercase text-primary-foreground">
            Zastosuj filtry
          </button>
          <Link href="/koordynator" className="inline-flex h-10 items-center justify-center rounded-lg border-2 border-foreground/20 px-5 text-xs font-bold uppercase">
            Wyczyść
          </Link>
        </form>
      </div>
    )
  }

  const canManageTeams = result.role === 'club_admin' || result.role === 'master_admin'
  const { metrics, teams } = result
  const reviewSummary = await getCoordinatorReviewSummaryAction(filters)

  return (
    <div className="space-y-8 pb-12">
      <header className="flex flex-col gap-4 border-b-2 border-foreground/15 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Panel koordynatora · {formatDate(result.periodStart)}–{formatDate(result.periodEnd)}
          </p>
          <h1 className="mt-1 font-heading text-4xl uppercase tracking-tight sm:text-5xl">{result.clubName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {result.role === 'coordinator'
              ? `Zakres odpowiedzialności: ${result.scopeTeamCount} przypisanych zespołów`
              : 'Zakres: wszystkie zespoły klubu'} · dane od {formatDate(result.periodStart)}. Oceny `- / 0 / +` opisują zmianę względem własnego poziomu zawodnika, nie ranking.
          </p>
        </div>
        {canManageTeams && <CoordinatorTeamForm />}
      </header>

      <form action="/koordynator" className="grid min-w-0 grid-cols-1 gap-3 rounded-2xl border-2 border-foreground/15 bg-card p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        <label className={filterLabelClassName}>
          Okres od
          <input name="start" type="date" max="9999-12-31" defaultValue={filters.startDate || ''} className={filterControlClassName} />
        </label>
        <label className={filterLabelClassName}>
          Okres do
          <input name="end" type="date" max="9999-12-31" defaultValue={filters.endDate || ''} className={filterControlClassName} />
        </label>
        <label className={filterLabelClassName}>
          Zespół
          <select name="team" defaultValue={filters.teamId || ''} className={`${filterControlClassName} truncate pr-8`}>
            <option className="bg-background text-foreground" value="">Wszystkie zespoły</option>
            {result.filterOptions.teams.map((team) => <option className="bg-background text-foreground" key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        </label>
        <label className={filterLabelClassName}>
          Zawodnik
          <select name="player" defaultValue={filters.playerId || ''} className={`${filterControlClassName} truncate pr-8`}>
            <option className="bg-background text-foreground" value="">Wszyscy zawodnicy</option>
            {result.filterOptions.players.map((player) => <option className="bg-background text-foreground" key={player.id} value={player.id}>{player.name}</option>)}
          </select>
        </label>
        <label className={filterLabelClassName}>
          Trener
          <select name="coach" defaultValue={filters.coachId || ''} className={`${filterControlClassName} truncate pr-8`}>
            <option className="bg-background text-foreground" value="">Wszyscy trenerzy</option>
            {result.filterOptions.coaches.map((coach) => <option className="bg-background text-foreground" key={coach.id} value={coach.id}>{coach.name}</option>)}
          </select>
        </label>
        <label className={filterLabelClassName}>
          Obecność
          <select name="attendance" defaultValue={filters.attendance || ''} className={filterControlClassName}>
            <option className="bg-background text-foreground" value="">Wszystkie statusy</option>
            <option className="bg-background text-foreground" value="present">Obecni</option>
            <option className="bg-background text-foreground" value="absent">Nieobecni</option>
          </select>
        </label>
        <AbsenceReasonFilter defaultValues={filters.absenceReasons} />
        <label className={filterLabelClassName}>
          Ocena
          <select name="score" defaultValue={filters.score || ''} className={filterControlClassName}>
            <option className="bg-background text-foreground" value="">Wszystkie</option>
            <option className="bg-background text-foreground" value="+">+</option>
            <option className="bg-background text-foreground" value="0">0</option>
            <option className="bg-background text-foreground" value="-">−</option>
          </select>
        </label>
        <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3 2xl:col-span-4">
          <button type="submit" className="h-10 rounded-lg border-2 border-foreground bg-primary px-5 text-xs font-bold uppercase text-primary-foreground">Zastosuj filtry</button>
          <Link href="/koordynator" className="inline-flex h-10 items-center rounded-lg border-2 border-foreground/20 px-5 text-xs font-bold uppercase">Wyczyść</Link>
        </div>
      </form>

      {teams.length > 0 && (
        <nav aria-label="Przejdź do raportu zespołu" className="flex flex-wrap gap-2">
          {teams.map((team) => (
            <a
              key={team.id}
              href={`#team-${team.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-foreground/20 bg-card px-3 py-1.5 text-sm font-semibold underline-offset-2 hover:bg-muted hover:underline"
            >
              <span>{team.name}</span>
              <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                {team.ageGroup}
              </span>
            </a>
          ))}
        </nav>
      )}

      <section aria-label="Podsumowanie klubu" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Aktywne zespoły" value={metrics.activeTeams} />
        <MetricCard label="Aktywni zawodnicy" value={metrics.activePlayers} />
        <MetricCard label="Zrealizowane treningi" value={metrics.completedTrainings} />
        <MetricCard label="Kompletność ocen" value={formatRate(metrics.completionRate)} detail={`${metrics.teamsNeedingEvaluation} zespołów ma niepełne oceny`} />
        <MetricCard label="Frekwencja" value={formatRate(metrics.attendanceRate)} detail="Na podstawie zapisanych ocen obecności" />
        <MetricCard label="Odpowiedzi ankiet" value={metrics.completedSurveys} detail={formatRate(metrics.surveyResponseRate)} />
      </section>

      {!reviewSummary.success ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          Nie udało się pobrać zgodności ocen trenerów: {reviewSummary.error}
        </p>
      ) : reviewSummary.rows.length > 0 ? (
        <section className="space-y-4 rounded-2xl border-2 border-foreground/15 bg-card p-5">
          <div>
            <h2 className="font-heading text-2xl uppercase">Zgodność ocen trenerów</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Duża rozbieżność to ocena + u jednego trenera i − u drugiego. Warto omówić takie przypadki na odprawie sztabu.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-foreground/15 text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Drużyna / typ</th>
                  <th className="py-2 pr-3">Trenerzy</th>
                  <th className="py-2 pr-3">Zgodność</th>
                  <th className="py-2 pr-3">Duże rozbieżności</th>
                  <th className="py-2">Porównanie</th>
                </tr>
              </thead>
              <tbody>
                {reviewSummary.rows.map((row) => (
                  <tr key={row.trainingId} className="border-b border-foreground/10 align-top">
                    <td className="py-3 pr-3 whitespace-nowrap">{formatDate(row.date)}</td>
                    <td className="py-3 pr-3">
                      {row.teamName}
                      <span className="block text-xs text-muted-foreground">{row.trainingType || '—'}</span>
                    </td>
                    <td className="py-3 pr-3">{row.primaryCoachName} · {row.reviewerName}</td>
                    <td className="py-3 pr-3">
                      {row.agreementPercent}%{row.agreementPercent < 60 && (
                        <span className="block font-semibold">Niska zgodność</span>
                      )}
                    </td>
                    <td className="py-3 pr-3">{row.majorDisagreements}</td>
                    <td className="py-3">
                      <Link
                        href={`/koordynator/trening/${row.trainingId}/porownanie`}
                        className="font-semibold underline decoration-primary underline-offset-2"
                      >
                        Porównaj
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {reviewSummary.coachPairs.length > 0 && (
            <div>
              <h3 className="font-bold">Podsumowanie par trenerów</h3>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {reviewSummary.coachPairs.map((pair) => (
                  <li
                    key={`${pair.primaryCoachName}-${pair.reviewerName}`}
                    className="rounded-lg border border-foreground/10 p-3 text-sm"
                  >
                    <span className="font-semibold">{pair.primaryCoachName} · {pair.reviewerName}</span>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Średnia zgodność {pair.averageAgreementPercent}% · wspólnie ocenione jednostki: {pair.reviewedUnits}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ) : null}

      {teams.length === 0 ? (
        <section className="rounded-2xl border-2 border-foreground/15 bg-card p-8 text-center">
          <h2 className="font-heading text-2xl uppercase">
            {result.role === 'coordinator' ? 'Brak zespołów w zakresie' : 'Brak zespołów w klubie'}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {result.role === 'coordinator'
              ? 'Administrator musi przypisać zespoły do Twojego profilu, aby pojawiły się tu raporty.'
              : 'Gdy administrator doda zespół i przypisze mu zawodników, pojawią się tu raporty.'}
          </p>
        </section>
      ) : (
        <section aria-label="Raporty zespołów" className="space-y-4">
          <div>
            <h2 className="font-heading text-3xl uppercase">Zespoły i realizacja pracy</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Kompletność liczona względem obecnego składu zespołu i zrealizowanych treningów w okresie.
            </p>
          </div>

          {teams.map((team) => (
            <details id={`team-${team.id}`} key={team.id} className="group scroll-mt-6 rounded-2xl border-2 border-foreground/15 bg-card">
              <summary className="cursor-pointer list-none p-5 [&::-webkit-details-marker]:hidden">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-heading text-2xl uppercase">{team.name}</h3>
                      <span className="rounded-md border border-primary/25 bg-primary/10 px-2 py-1 font-mono text-xs font-bold text-primary">{team.ageGroup}</span>
                      {!team.isActive && <span className="text-xs font-bold text-muted-foreground">Nieaktywny</span>}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {team.playersCount} zawodników · trenerzy: {team.coaches.length > 0 ? team.coaches.join(', ') : 'brak przypisania'}
                    </p>
                  </div>
                  <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4">
                    <TeamStat label="Treningi" value={team.metrics.completedTrainings} />
                    <TeamStat label="Kompletność" value={formatRate(team.metrics.completionRate)} />
                    <TeamStat label="Frekwencja" value={formatRate(team.metrics.attendanceRate)} />
                    <TeamStat label="Ankiety" value={formatRate(team.metrics.surveyResponseRate)} />
                  </div>
                </div>
                <span className="mt-3 block text-xs font-semibold text-primary group-open:hidden">Rozwiń raport zespołu ↓</span>
                <span className="mt-3 hidden text-xs font-semibold text-primary group-open:block">Zwiń raport zespołu ↑</span>
              </summary>

              <div className="space-y-6 border-t border-foreground/10 p-5">
                <div className="grid gap-5 lg:grid-cols-2">
                  <div>
                    <h4 className="font-bold">Oceny z ostatnich treningów</h4>
                    <div className="mt-2 flex flex-wrap gap-3 text-sm">
                      <span>+ {team.metrics.scoreTotals.plus}</span>
                      <span>0 {team.metrics.scoreTotals.zero}</span>
                      <span>− {team.metrics.scoreTotals.minus}</span>
                    </div>
                    <h4 className="mt-4 font-bold">Powody nieobecności</h4>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Kontuzja {formatAbsenceShare(team.metrics.absenceReasons.injury, team.metrics.absenceReasons)} ·
                      choroba {formatAbsenceShare(team.metrics.absenceReasons.sick, team.metrics.absenceReasons)} ·
                      usprawiedliwione {formatAbsenceShare(team.metrics.absenceReasons.excused, team.metrics.absenceReasons)} ·
                      nieusprawiedliwione {formatAbsenceShare(team.metrics.absenceReasons.unexcused, team.metrics.absenceReasons)}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-bold">Ankiety po treningu</h4>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Wypełniono {team.metrics.surveyCompletedCount} z {team.metrics.surveyIssuedCount} wysłanych ankiet.
                      Średnie: zmęczenie {team.metrics.averageFatigue ?? '—'}/5, zadowolenie {team.metrics.averageSatisfaction ?? '—'}/5.
                    </p>
                    {team.metrics.surveyResponseRate != null && team.metrics.surveyResponseRate < 50 && (
                      <p className="mt-2 text-sm font-bold text-amber-700">Mało odpowiedzi — wnioski ostrożnie.</p>
                    )}
                    <h4 className="mt-4 font-bold">Sztab</h4>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {team.coaches.length > 0 ? team.coaches.join(', ') : 'Nie przypisano trenerów do zespołu.'}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-foreground/10 p-4">
                  <h4 className="font-bold">Samopoczucie zawodników</h4>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <TeamStat label="Nastrój" value={team.metrics.averageMood == null ? '—' : `${team.metrics.averageMood}/5`} />
                    <TeamStat label="Radość z treningów" value={team.metrics.averageEnjoyment == null ? '—' : `${team.metrics.averageEnjoyment}/5`} />
                    <TeamStat label="Poczucie przynależności" value={team.metrics.averageBelonging == null ? '—' : `${team.metrics.averageBelonging}/5`} />
                  </div>
                  {team.metrics.averageMood == null && team.metrics.averageEnjoyment == null && team.metrics.averageBelonging == null && (
                    <p className="mt-2 text-xs text-muted-foreground">— brak ankiet w okresie</p>
                  )}
                  <WellbeingChart data={team.metrics.wellbeingTrend} />
                  <p className="mt-2 text-xs text-muted-foreground">
                    Na podstawie {team.metrics.surveyCompletedCount} ankiet
                  </p>
                  {team.metrics.lowMoodPlayersCount > 0 && (
                    <div className="mt-3 text-sm">
                      <p className="font-semibold">
                        {team.metrics.lowMoodPlayersCount} zawodników ze słabszym nastrojem w ostatnich ankietach
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {team.players
                          .filter((player) => team.metrics.lowMoodPlayerIds.includes(player.id))
                          .map((player) => (
                            <Link
                              key={player.id}
                              href={`/koordynator/zawodnik/${player.id}`}
                              className="underline decoration-primary underline-offset-2"
                            >
                              {player.jerseyNumber ? `#${player.jerseyNumber} ` : ''}{player.name}
                            </Link>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-bold">Trend ocen na zrealizowanych treningach</h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Ostatnie {team.scoreTrend.length} treningów; słupki pokazują udział ocen + / 0 / −. Brak słupka oznacza brak zarejestrowanych ocen.
                  </p>
                  {team.scoreTrend.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">Brak zrealizowanych treningów w okresie.</p>
                  ) : (
                    <ol className="mt-3 space-y-3">
                      {team.scoreTrend.map((training) => {
                        const total = training.scores.plus + training.scores.zero + training.scores.minus
                        return (
                          <li key={training.id} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] sm:items-center">
                            <Link
                              href={`/koordynator/trening/${training.id}`}
                              className="text-sm font-semibold underline decoration-primary underline-offset-2"
                            >
                              {formatDate(training.date)}
                            </Link>
                            <ScoreTrendBar scores={training.scores} total={total} />
                            <span className="text-xs text-muted-foreground">
                              + {training.scores.plus} · 0 {training.scores.zero} · − {training.scores.minus}
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  )}
                  <div className="mt-2 flex gap-3 text-xs text-muted-foreground" aria-hidden="true">
                    <span><span className="text-plus">■</span> +</span>
                    <span><span className="text-zero">■</span> 0</span>
                    <span><span className="text-minus">■</span> −</span>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold">Regularność ocen według trenera</h4>
                  {team.coachProcess.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">Brak zrealizowanych treningów w okresie.</p>
                  ) : (
                    <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                      {team.coachProcess.map((coach) => (
                        <li key={coach.name} className="rounded-lg border border-foreground/10 p-3 text-sm">
                          <span className="font-semibold">{coach.name}</span>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {coach.completedTrainings} treningów · oceny {coach.evaluatedPlayers}/{coach.expectedEvaluations} · kompletność {formatRate(coach.completionRate)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h4 className="font-bold">Treningi i kompletność ocen</h4>
                  {team.trainings.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">Brak treningów w wybranym okresie.</p>
                  ) : (
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[650px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-foreground/15 text-xs uppercase text-muted-foreground">
                            <th className="py-2 pr-3">Data / temat</th>
                            <th className="py-2 pr-3">Trener</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2 pr-3">Oceny</th>
                            <th className="py-2 pr-3">Frekwencja</th>
                            <th className="py-2">Rozkład + / 0 / −</th>
                          </tr>
                        </thead>
                        <tbody>
                          {team.trainings.map((training) => (
                            <tr key={training.id} className="border-b border-foreground/10">
                              <td className="py-3 pr-3">
                                <Link className="font-semibold underline decoration-primary underline-offset-2" href={`/koordynator/trening/${training.id}`}>
                                  {formatDate(training.date)}
                                </Link>
                                <span className="block text-xs text-muted-foreground">{training.topic || 'Bez tematu'}</span>
                              </td>
                              <td className="py-3 pr-3">{training.coachName}</td>
                              <td className="py-3 pr-3">{training.status === 'completed' ? 'Zrealizowany' : training.status}</td>
                              <td className="py-3 pr-3">{training.evaluatedCount}/{training.expectedCount} ({formatRate(training.completionRate)})</td>
                              <td className="py-3 pr-3">{formatRate(training.attendanceRate)}</td>
                              <td className="py-3">{training.scores.plus} / {training.scores.zero} / {training.scores.minus}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-bold">Zawodnicy i przejście do historii</h4>
                  {team.players.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">Brak aktywnych zawodników w aktualnym składzie.</p>
                  ) : (
                    <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {team.players.map((player) => (
                        <li key={player.id} className="rounded-lg border border-foreground/10 p-3 text-sm">
                          <Link className="font-semibold underline decoration-primary underline-offset-2" href={`/koordynator/zawodnik/${player.id}`}>
                            {player.jerseyNumber ? `#${player.jerseyNumber} ` : ''}{player.name}
                          </Link>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Frekwencja: {formatRate(player.attendanceRate)} · ostatnie oceny: {player.recentScores.join(' / ') || 'brak'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  )
}

function MetricCard({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return (
    <div className="rounded-2xl border-2 border-foreground/15 bg-card p-5">
      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-2 font-heading text-4xl">{value}</p>
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
    </div>
  )
}

function TeamStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-foreground/10 bg-background/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-2xl">{value}</p>
    </div>
  )
}

function ScoreTrendBar({
  scores,
  total,
}: {
  scores: { plus: number; zero: number; minus: number }
  total: number
}) {
  const percent = (count: number) => total > 0 ? `${(count / total) * 100}%` : '0%'

  return (
    <div
      role="img"
      aria-label={`Rozkład ocen: plus ${scores.plus}, zero ${scores.zero}, minus ${scores.minus}`}
      className="flex h-3 overflow-hidden rounded-full bg-muted"
    >
      {total > 0 && (
        <>
          <span className="bg-plus" style={{ width: percent(scores.plus) }} />
          <span className="bg-zero" style={{ width: percent(scores.zero) }} />
          <span className="bg-minus" style={{ width: percent(scores.minus) }} />
        </>
      )}
    </div>
  )
}
