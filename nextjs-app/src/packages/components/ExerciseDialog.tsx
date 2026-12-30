'use client'

import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { ExerciseForm } from '@/packages/supabase/services/apiCatalog'
import type { CatalogInterface, ExerciseInterface } from '@/packages/types/WorkoutInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'
import { isVideoUrl } from '@/packages/utils/video'

// `start` y `note`: valores sugeridos para un ejercicio nuevo y qué debe revisar el coach.
type Props = { start?: Partial<ExerciseForm>; note?: string; exercise: ExerciseInterface | null; catalog: CatalogInterface; isSaving: boolean; onClose: () => void; onSave: (id: string | null, form: ExerciseForm) => Promise<boolean>; onArchive?: (exercise: ExerciseInterface) => Promise<boolean> }

export const ExerciseDialog = ({ start, note, exercise, catalog, isSaving, onClose, onSave, onArchive }: Props) => {
  const t = useTranslations('exercises')
  const [form, setForm] = useState<ExerciseForm>({
    name: exercise?.name ?? start?.name ?? '', group: exercise?.group || start?.group || (catalog.groups[0]?.code ?? ''), videoUrl: exercise?.videoUrl ?? '', notes: exercise?.notes ?? '',
    equipment: exercise?.equipment ?? [], muscles: exercise?.muscles.map(({ code, role }) => ({ code, role })) ?? start?.muscles ?? [],
  })
  const [gear, setGear] = useState(form.equipment.join(', '))
  const [tried, setTried] = useState(false)
  const equipment = gear.split(',').map((x) => x.trim()).filter(Boolean)
  const wrong = { name: form.name.trim() ? '' : t('needName'), video: !form.videoUrl.trim() || isVideoUrl(form.videoUrl.trim()) ? '' : t('badVideo'), gear: equipment.length > 10 || equipment.some((x) => x.length > 40) ? t('badGear') : '' }
  // Nada → principal → ayuda → nada
  const cycle = (code: string) => {
    const now = form.muscles.find((m) => m.code === code)?.role
    const rest = form.muscles.filter((m) => m.code !== code)
    setForm({ ...form, muscles: now === 'secondary' ? rest : [...rest, { code, role: now === 'primary' ? 'secondary' : 'primary' }] })
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (wrong.name || wrong.video || wrong.gear) return
    if (await onSave(exercise?.id ?? null, { ...form, name: form.name.trim(), videoUrl: form.videoUrl.trim(), equipment })) onClose()
  }
  return (
    <Dialog open side onClose={onClose} title={exercise ? t('editTitle') : t('new')}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {note && <Note>{note}</Note>}
        <TextField label={t('name')} maxLength={120} value={form.name} error={tried ? wrong.name : ''} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <SelectField label={t('group')} value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>{catalog.groups.map((g) => <option key={g.code} value={g.code}>{g.name}</option>)}</SelectField>
        <TextField label={t('videoLabel')} hint={t('videoHint')} type="url" value={form.videoUrl} error={tried ? wrong.video : ''} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} />
        <TextField label={t('gear')} hint={t('gearHint')} value={gear} error={tried ? wrong.gear : ''} onChange={(e) => setGear(e.target.value)} />
        <TextArea label={t('technique')} maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <fieldset>
          <legend className="text-[14px] leading-5 font-semibold">{t('muscles')}</legend>
          <p className="pb-2 text-[14px] leading-5 text-mute">{t('musclesHint')}</p>
          {catalog.regions.map((region) => (
            <details key={region.code} open={form.muscles.some((m) => catalog.muscles.find((x) => x.code === m.code)?.region === region.code)} className="border-t border-surface">
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{region.name}</summary>
              <div className="flex flex-wrap gap-2 pb-3">
                {catalog.muscles.filter((m) => m.region === region.code).map((m) => {
                  const role = form.muscles.find((x) => x.code === m.code)?.role
                  return <button key={m.code} type="button" aria-pressed={Boolean(role)} onClick={() => cycle(m.code)} className={`min-h-11 rounded-full border-2 px-3.5 text-[14px] font-semibold ${role === 'primary' ? 'border-primary bg-primary text-on-primary' : role ? 'border-link' : 'border-surface bg-surface'}`}>{m.name}{role && `, ${t(role)}`}</button>
                })}
              </div>
            </details>
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-2.5 pt-2">
          <Button type="submit" busy={isSaving} className="flex-1">{t('save')}</Button>
          {exercise && onArchive && <Button tone="danger" busy={isSaving} onClick={async () => { if (await onArchive(exercise)) onClose() }}>{t('archive')}</Button>}
        </div>
      </form>
    </Dialog>
  )
}
