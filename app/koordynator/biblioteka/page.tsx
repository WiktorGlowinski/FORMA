import Link from 'next/link'
import { connection } from 'next/server'
import { listExercisesAction, listTemplatesAction } from '@/app/actions/session-plans'
import { ExerciseLibrary } from '@/components/coordinator/exercise-library'

export const instant = false

export const metadata = {
  title: 'Biblioteka ćwiczeń | FORMA',
}

const filterLabelClassName = 'min-w-0 space-y-1 text-xs font-bold uppercase text-muted-foreground'
const filterControlClassName = 'block h-auto min-h-10 w-full min-w-0 max-w-full rounded-lg border-2 border-foreground/20 bg-background px-3 py-2 text-sm leading-normal text-foreground'

export default async function CoordinatorLibraryPage(
  props: {
    searchParams: Promise<Record<string, string | string[] | undefined>>
  }
) {
  await connection()
  const query = await props.searchParams
  const search = typeof query.search === 'string' ? query.search.trim().slice(0, 120) : ''
  const theme = typeof query.theme === 'string' ? query.theme.trim().slice(0, 80) : ''
  const ageGroup = typeof query.ageGroup === 'string' ? query.ageGroup.trim().slice(0, 40) : ''
  const tab = typeof query.tab === 'string' && query.tab === 'szablony' ? 'szablony' : 'cwiczenia'

  const unfilteredResult = await listExercisesAction({})
  if (!unfilteredResult.success) {
    return (
      <div className="space-y-6 pb-12">
        <header className="border-b-2 border-foreground/15 pb-5">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Panel koordynatora</p>
          <h1 className="mt-1 font-heading text-4xl uppercase sm:text-5xl">Biblioteka ćwiczeń</h1>
        </header>
        <div role="alert" className="rounded-lg border-2 border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {unfilteredResult.error}
        </div>
      </div>
    )
  }

  const hasFilters = search !== '' || theme !== '' || ageGroup !== ''
  const filteredResult = hasFilters
    ? await listExercisesAction({
      search: search || undefined,
      theme: theme || undefined,
      ageGroup: ageGroup || undefined,
    })
    : unfilteredResult

  if (!filteredResult.success) {
    return (
      <div className="space-y-6 pb-12">
        <header className="border-b-2 border-foreground/15 pb-5">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Panel koordynatora</p>
          <h1 className="mt-1 font-heading text-4xl uppercase sm:text-5xl">Biblioteka ćwiczeń</h1>
        </header>
        <div role="alert" className="rounded-lg border-2 border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {filteredResult.error}
        </div>
      </div>
    )
  }

  const themes = [...new Set(unfilteredResult.data.flatMap((exercise) => exercise.themes))]
    .filter((value) => value.length > 0)
    .sort((left, right) => left.localeCompare(right, 'pl'))
  const ageGroups = [...new Set(unfilteredResult.data.flatMap((exercise) => exercise.ageGroups))]
    .filter((value) => value.length > 0)
    .sort((left, right) => left.localeCompare(right, 'pl'))
  const exercises = filteredResult.data
  const templatesResult = tab === 'szablony' ? await listTemplatesAction() : null
  if (tab === 'szablony' && templatesResult && !templatesResult.success) {
    return (
      <div className="space-y-6 pb-12">
        <header className="border-b-2 border-foreground/15 pb-5">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Panel koordynatora</p>
          <h1 className="mt-1 font-heading text-4xl uppercase sm:text-5xl">Biblioteka ćwiczeń</h1>
        </header>
        <div role="alert" className="rounded-lg border-2 border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          {templatesResult.error}
        </div>
      </div>
    )
  }
  const templates = templatesResult?.success ? templatesResult.data : []

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b-2 border-foreground/15 pb-5">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Panel koordynatora</p>
        <h1 className="mt-1 font-heading text-4xl uppercase sm:text-5xl">Biblioteka ćwiczeń</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Ćwiczenia dostępne w bibliotece klubu.
        </p>
      </header>

      <nav aria-label="Zakładki biblioteki" className="flex gap-2 border-b-2 border-foreground/15">
        <Link
          href="/koordynator/biblioteka"
          aria-current={tab === 'cwiczenia' ? 'page' : undefined}
          className={`border-b-2 px-4 pb-3 font-heading text-sm uppercase tracking-wide ${tab === 'cwiczenia' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
        >
          Ćwiczenia
        </Link>
        <Link
          href="/koordynator/biblioteka?tab=szablony"
          aria-current={tab === 'szablony' ? 'page' : undefined}
          className={`border-b-2 px-4 pb-3 font-heading text-sm uppercase tracking-wide ${tab === 'szablony' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
        >
          Szablony
        </Link>
      </nav>

      {tab === 'szablony' ? (
        templates.length === 0 ? (
          <div className="rounded-lg border-2 border-foreground/15 bg-card p-6">
            <h2 className="font-heading text-2xl uppercase">Brak szablonów</h2>
            <p className="mt-1 text-sm text-muted-foreground">Nie zapisano jeszcze szablonów konspektów.</p>
          </div>
        ) : (
          <section aria-label="Lista szablonów" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {templates.map((template) => (
              <article key={template.id} className="rounded-lg border-2 border-foreground/15 bg-card p-4 shadow-[2px_2px_0_0_var(--foreground)]">
                <h2 className="font-heading text-2xl uppercase leading-tight">{template.name}</h2>
                <p className="mt-2 font-mono text-xs text-muted-foreground">{template.blockCount} {template.blockCount === 1 ? 'blok' : 'bloki'}</p>
                {template.goal && <p className="mt-3 text-sm"><span className="font-bold">Cel:</span> {template.goal}</p>}
                {template.equipment && <p className="mt-2 text-sm text-muted-foreground">{template.equipment}</p>}
              </article>
            ))}
          </section>
        )
      ) : (
      <>
      <form
        action="/koordynator/biblioteka"
        className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border-2 border-foreground/15 bg-card p-4 sm:grid-cols-2 xl:grid-cols-[minmax(14rem,2fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_auto]"
      >
        <label className={filterLabelClassName}>
          Wyszukaj
          <input
            type="search"
            name="search"
            defaultValue={search}
            placeholder="Nazwa ćwiczenia"
            maxLength={120}
            className={filterControlClassName}
          />
        </label>
        <div className="min-w-0 space-y-1">
          <label htmlFor="library-filter-theme" className="block text-xs font-bold uppercase text-muted-foreground">
            Temat
          </label>
          <select id="library-filter-theme" name="theme" defaultValue={theme} className={`${filterControlClassName} truncate pr-8`}>
            <option className="bg-background text-foreground" value="">Wszystkie tematy</option>
            {themes.map((value) => (
              <option className="bg-background text-foreground" key={value} value={value}>{value}</option>
            ))}
          </select>
        </div>
        <div className="min-w-0 space-y-1">
          <label htmlFor="library-filter-age-group" className="block text-xs font-bold uppercase text-muted-foreground">
            Kategoria wiekowa
          </label>
          <select id="library-filter-age-group" name="ageGroup" defaultValue={ageGroup} className={`${filterControlClassName} truncate pr-8`}>
            <option className="bg-background text-foreground" value="">Wszystkie kategorie</option>
            {ageGroups.map((value) => (
              <option className="bg-background text-foreground" key={value} value={value}>{value}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <button type="submit" className="h-10 rounded-lg border-2 border-foreground bg-primary px-5 text-xs font-bold uppercase text-primary-foreground">
            Szukaj
          </button>
          {hasFilters && (
            <Link href="/koordynator/biblioteka" className="inline-flex h-10 items-center rounded-lg border-2 border-foreground/20 px-5 text-xs font-bold uppercase">
              Wyczyść
            </Link>
          )}
        </div>
      </form>

      {exercises.length === 0 ? (
        <ExerciseLibrary exercises={[]} />
      ) : (
        <ExerciseLibrary exercises={exercises} />
      )}
      </>
      )}
    </div>
  )
}
