'use client'

import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

export const absenceReasonOptions = [
  { value: 'injury', label: 'Kontuzja' },
  { value: 'sick', label: 'Choroba' },
  { value: 'excused', label: 'Usprawiedliwiona' },
  { value: 'unexcused', label: 'Nieusprawiedliwiona' },
] as const

export type AbsenceReason = (typeof absenceReasonOptions)[number]['value']

export function AbsenceReasonFilter({
  defaultValues = [],
}: {
  defaultValues?: AbsenceReason[]
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [selected, setSelected] = useState<AbsenceReason[]>(defaultValues)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  function toggleValue(value: AbsenceReason) {
    setSelected((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
    )
  }

  const buttonLabel = selected.length === 0
    ? 'Wszystkie'
    : selected.length === 1
      ? absenceReasonOptions.find((option) => option.value === selected[0])?.label
      : `Wybrano: ${selected.length}`

  return (
    <div ref={containerRef} className="relative min-w-0 text-xs font-bold uppercase text-muted-foreground">
      <span className="block">Powód nieobecności</span>
      {selected.map((value) => (
        <input key={value} type="hidden" name="absence" value={value} />
      ))}
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => setIsOpen((open) => !open)}
        className="flex h-auto min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-foreground/20 bg-background px-2 py-2 text-left text-sm leading-normal normal-case tracking-normal text-foreground"
      >
        <span className="min-w-0 break-words">{buttonLabel}</span>
        <ChevronDown className={`size-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-50 mt-1 max-h-64 w-full min-w-0 overflow-y-auto rounded-lg border border-foreground/20 bg-background p-1 text-foreground shadow-md"
        >
          {absenceReasonOptions.map((option) => {
            const isSelected = selected.includes(option.value)
            return (
              <label
                key={option.value}
                role="option"
                aria-selected={isSelected}
                className="flex min-h-0 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm font-normal normal-case tracking-normal hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleValue(option.value)}
                  className="size-4 shrink-0 accent-primary"
                />
                <span className="min-w-0 break-words">{option.label}</span>
              </label>
            )
          })}
        </div>
      )}
    </div>
  )
}
