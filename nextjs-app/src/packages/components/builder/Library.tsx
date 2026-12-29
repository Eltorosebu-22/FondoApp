'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { CatalogInterface, ExerciseInterface } from '@/packages/types/WorkoutInterface'
import { IconButton } from '@/packages/ui/Button'
import { Chips, SearchField } from '@/packages/ui/Field'
import { matches } from '@/packages/utils/text'

const PAGE = 40

export const Library = ({ catalog, canAdd, onAdd }: { catalog: CatalogInterface; canAdd: boolean; onAdd: (exercise: ExerciseInterface) => void }) => {
  const t = useTranslations('builder.library')
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const usable = catalog.exercises.filter((e) => !e.archived && (e.mine || catalog.useAfondo))
  const list = usable.filter((e) => (!group || e.group === group) && matches(e.name, query))
  if (!usable.length) return <p className="text-mute">{t('empty')} <Link href="/ejercicios" className="font-semibold text-link underline underline-offset-4">{t('create')}</Link></p>
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <SearchField label={t('search')} value={query} onSearch={setQuery} />
      <Chips label={t('group')} wrap={false} value={group} onPick={setGroup} options={[{ value: '', label: t('all') }, ...catalog.groups.filter((g) => usable.some((e) => e.group === g.code)).map((g) => ({ value: g.code, label: g.name }))]} />
      <ul className="max-h-[46vh] overflow-y-auto">
        {list.slice(0, PAGE).map((e) => (
          <li key={e.id} draggable={canAdd} onDragStart={(event) => event.dataTransfer.setData('text/plain', `ejercicio:${e.id}`)} className="flex min-h-14 items-center gap-2 border-t border-surface">
            <span className={`min-w-0 flex-1 ${canAdd ? 'cursor-grab' : ''}`}><strong className="block leading-5">{e.name}</strong><span className="text-[14px] leading-5 text-mute">{catalog.groups.find((g) => g.code === e.group)?.name}</span></span>
            <IconButton icon="plus" label={t('add', { name: e.name })} disabled={!canAdd} onClick={() => onAdd(e)} className="bg-surface text-link!" />
          </li>
        ))}
        {!list.length && <li className="py-6 text-center text-mute">{t('none')}</li>}
        {list.length > PAGE && <li className="py-3 text-center text-mute">{t('more', { count: list.length - PAGE })}</li>}
      </ul>
    </div>
  )
}
