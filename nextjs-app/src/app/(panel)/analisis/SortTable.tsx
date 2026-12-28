'use client'

import { useState, type ReactNode } from 'react'
import { Icon } from '@/packages/ui/Icon'

export type Column<T> = { key: string; label: string; sort: (row: T) => string | number; cell: (row: T) => ReactNode }

export const SortTable = <T,>({ rows, columns, rowKey, initial }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; initial: string }) => {
  const [by, setBy] = useState({ key: initial, down: true })
  const column = columns.find((c) => c.key === by.key)!
  const sorted = [...rows].sort((a, b) => {
    const [x, y] = [column.sort(a), column.sort(b)]
    return (typeof x === 'string' ? x.localeCompare(String(y), 'es') : x - Number(y)) * (by.down ? -1 : 1)
  })
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px]">
        <thead><tr>{columns.map((c) => (
          <th key={c.key} scope="col" aria-sort={by.key === c.key ? (by.down ? 'descending' : 'ascending') : undefined} className="text-left"><button type="button" onClick={() => setBy({ key: c.key, down: by.key === c.key ? !by.down : true })} className="flex min-h-11 items-center gap-1.5 pr-3 font-semibold text-mute hover:text-ink">{c.label}{by.key === c.key && <Icon name={by.down ? 'down' : 'up'} size={14} />}</button></th>
        ))}</tr></thead>
        <tbody>{sorted.map((row) => <tr key={rowKey(row)} className="border-t border-surface">{columns.map((c) => <td key={c.key} className="py-3 pr-3 align-middle">{c.cell(row)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}
