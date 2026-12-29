type Props<T extends string> = { label: string; options: { value: T; label: string }[]; value: T; onPick: (value: T) => void; disabled?: boolean }

// Dos o tres opciones que se excluyen, en una sola pieza.
export const Segmented = <T extends string>({ label, options, value, onPick, disabled }: Props<T>) => (
  <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-[28px] bg-surface p-1">
    {options.map((o) => (
      <button key={o.value} type="button" aria-pressed={o.value === value} disabled={disabled} onClick={() => onPick(o.value)} className={`min-h-11 rounded-full px-5 font-bold disabled:cursor-not-allowed ${o.value === value ? 'bg-primary text-on-primary' : 'text-ink not-disabled:hover:bg-surface-over not-disabled:active:bg-surface-down'}`}>{o.label}</button>
    ))}
  </div>
)
