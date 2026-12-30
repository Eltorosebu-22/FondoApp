'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { disciplineIcon } from '@/packages/constants/disciplines'
import type { TemplateInterface } from '@/packages/types/ProgramInterface'
import { SearchField } from '@/packages/ui/Field'
import { IconTile } from '@/packages/ui/IconTile'
import { matches } from '@/packages/utils/text'

type Props = { templates: TemplateInterface[]; picked: string | null; onPick: (id: string) => void; canDrag?: boolean }
export const TemplateList = ({ templates, picked, onPick, canDrag }: Props) => {
  const t = useTranslations('programs')
  const [query, setQuery] = useState('')
  const list = templates.filter((x) => matches(x.title, query))
  if (!templates.length) return <p className="text-mute">{t('noTemplates')}</p>
  return (
    <div className="flex flex-col gap-2">
      {templates.length > 6 && <SearchField label={t('search')} value={query} onSearch={setQuery} />}
      {list.map((x) => (
        <button key={x.id} type="button" aria-pressed={picked === x.id} draggable={canDrag} onDragStart={(e) => e.dataTransfer.setData('text/plain', `plantilla:${x.id}`)} onClick={() => onPick(x.id)}
          className={`flex min-h-[60px] w-full items-center gap-3 rounded-[20px] border-2 px-2.5 py-1.5 text-left ${picked === x.id ? 'border-link bg-surface' : 'border-surface bg-bg hover:bg-outline-over'}`}>
          <IconTile name={disciplineIcon(x.discipline)} size={40} /><span className="min-w-0"><strong className="block leading-5 break-words">{x.title}</strong>{x.minutes && <span className="text-[14px] leading-5 text-mute">{x.minutes} min</span>}</span>
        </button>
      ))}
      {!list.length && <p className="text-mute">{t('none')}</p>}
    </div>
  )
}
