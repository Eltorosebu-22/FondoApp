'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useState, type FormEvent } from 'react'
import type { useContentStore } from '@/packages/hooks/useStore/useContentStore'
import type { ContentItemInterface } from '@/packages/types/ContentInterface'
import { Button } from '@/packages/ui/Button'
import { Dialog } from '@/packages/ui/Dialog'
import { Chips, SelectField, TextArea, TextField } from '@/packages/ui/Field'
import { isVideoUrl } from '@/packages/utils/video'

export const ContentDialog = ({ item, store, onClose }: { item: ContentItemInterface; store: ReturnType<typeof useContentStore>; onClose: () => void }) => {
  const t = useTranslations('content')
  const { data, isSaving, startSave, startRemove } = store
  const isNew = !item.id
  // El id nace con el formulario: un reintento no lo sube dos veces.
  const [newId] = useState(() => crypto.randomUUID())
  const [form, setForm] = useState(item)
  const [tried, setTried] = useState(false)
  const set = (part: Partial<ContentItemInterface>) => setForm({ ...form, ...part })
  const isWorkout = form.kind === 'workout'
  const wrong = { title: isWorkout || form.title.trim() ? '' : t('needTitle'), video: form.kind !== 'video' || isVideoUrl(form.videoUrl.trim()) ? '' : t('badVideo'), body: form.kind !== 'tip' || form.body.trim() ? '' : t('needBody'), workout: !isWorkout || form.id ? '' : t('needWorkout') }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.values(wrong).some(Boolean)) return
    if (await startSave({ ...form, id: form.id || newId, title: form.title.trim() })) onClose()
  }
  return (
    <Dialog open side onClose={onClose} title={isNew ? t('add') : t('editTitle')}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {isNew && <Chips label={t('kind')} value={form.kind} onPick={(kind) => set({ kind, id: '' })} options={(['video', 'tip', 'workout'] as const).map((k) => ({ value: k, label: t(`kinds.${k}`) }))} />}
        {isWorkout ? isNew && (data.workouts.length
          ? <SelectField label={t('which')} value={form.id} error={tried ? wrong.workout : ''} onChange={(e) => set({ id: e.target.value })}><option value="">{t('pick')}</option>{data.workouts.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</SelectField>
          : <p className="text-mute">{t('noWorkouts')} <Link href="/rutinas" className="font-semibold text-primary underline underline-offset-4">{t('goWorkouts')}</Link></p>)
          : <><TextField label={t('name')} maxLength={120} value={form.title} error={tried ? wrong.title : ''} onChange={(e) => set({ title: e.target.value })} />
            {form.kind === 'video' && <TextField label={t('video')} hint={t('videoHint')} type="url" value={form.videoUrl} error={tried ? wrong.video : ''} onChange={(e) => set({ videoUrl: e.target.value })} />}
            <TextArea label={form.kind === 'tip' ? t('tip') : t('explain')} rows={form.kind === 'tip' ? 9 : 4} maxLength={5000} value={form.body} error={tried ? wrong.body : ''} onChange={(e) => set({ body: e.target.value })} /></>}
        <div><p className="pb-1.5 text-[14px] leading-5 font-semibold">{t('who')}</p><Chips label={t('who')} value={form.audience} onPick={(audience) => set({ audience })} options={[{ value: 'athletes', label: t('status.athletes') }, { value: 'public', label: t('everyone') }]} />
          <p className="pt-1.5 text-[14px] leading-5 text-mute">{form.audience === 'athletes' ? t('athletesText') : data.isListed ? t('publicText') : t('waitingText')}</p></div>
        <div className="flex flex-wrap gap-2.5"><Button type="submit" busy={isSaving} disabled={isWorkout && isNew && !data.workouts.length} className="flex-1">{t(isNew ? 'share' : 'save')}</Button>
          {!isNew && <Button tone="danger" busy={isSaving} onClick={async () => { if (await startRemove(item)) onClose() }}>{t(isWorkout ? 'stop' : 'delete')}</Button>}</div>
      </form>
    </Dialog>
  )
}
