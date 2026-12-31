import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextInput, View } from 'react-native'
import { useMaxesStore } from '../hooks/useStore/useMaxesStore'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import type { MaxInterface, PlanInterface } from '../types/PlanInterface'
import { Button, RoundButton } from '../ui/Button'
import { Note, Pad, Screen } from '../ui/Layout'
import { Text } from '../ui/Text'
import { FONTS, useTheme } from '../ui/theme'
import { shortDay, today } from '../utils/dates'
import { goBack } from '../utils/navigation'
import { allItems, GRAMS, maxOf, weightText } from '../utils/workout'

interface RowInterface { id: string; name: string; max?: MaxInterface; twin?: MaxInterface }
const same = (a: string, b = '') => a.trim().toLowerCase() === b.trim().toLowerCase()
// Los que ya tiene, y los que su coach pide en porcentaje y todavía no tienen máximo.
const rowsOf = (plan: PlanInterface): RowInterface[] => {
  const rows = new Map<string, RowInterface>()
  for (const max of plan.maxes) if (max.exerciseId && max.name && !rows.has(max.exerciseId)) rows.set(max.exerciseId, { id: max.exerciseId, name: max.name, max })
  for (const w of plan.workouts) for (const item of allItems(w.content)) {
    const id = item.exercise_id
    const name = w.exercises.find((e) => e.id === id)?.name
    const asksPercent = [item.load, ...(item.set_list ?? []).map((s) => s.load)].some((l) => l?.unit === 'pct_1rm')
    // El mismo ejercicio con otro coach: se propone, no se copia solo (ADR-049).
    if (id && name && asksPercent && !rows.has(id) && maxOf(plan.maxes, id) === undefined) rows.set(id, { id, name, twin: plan.maxes.find((m) => same(name, m.name)) })
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

export const MaxesView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { plan, coachName } = usePlanStore()
  const { isSaving, error, isSaved, startSave } = useMaxesStore()
  const [typed, setTyped] = useState<Record<string, string>>({})
  const back = <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
  if (!plan) return <Screen><Pad gap={12}>{back}<Text kind="title">{t('records.title')}</Text></Pad></Screen>

  const unit = plan.units.weight
  const rows = rowsOf(plan)
  const canWrite = plan.coaches.length > 0
  const shown = (grams?: number) => (grams === undefined ? '' : String(Number((grams / GRAMS[unit]).toFixed(1))))
  const changed = rows.flatMap((r) => {
    const text = typed[r.id]
    return text && text !== shown(r.max?.grams) ? [{ exerciseId: r.id, name: r.name, grams: Math.round(Number(text) * GRAMS[unit]) }] : []
  })
  const isWrong = changed.some((c) => !(c.grams >= 1000 && c.grams <= 1_000_000))
  const sourceOf = ({ max }: RowInterface) => {
    if (!max) return t('records.empty')
    const name = max.tenantId ? coachName(max.tenantId).split(' ')[0] : ''
    return [max.at && shortDay(today(new Date(max.at))), max.byAthlete ? t('records.you') : name && t('records.coach', { name })].filter(Boolean).join(', ')
  }
  return (
    <Screen>
      <Pad gap={16}>
        {back}
        <View><Text kind="title">{t('records.title')}</Text><Text tone="mute">{t('records.subtitle')}</Text></View>
        <View style={{ borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors.surface }}><Text>{t(rows.length ? 'records.why' : 'records.none')}</Text></View>
        {!canWrite && <Note text={t('records.noCoach')} />}
        {rows.map((r) => (
          <View key={r.id} style={{ gap: 4, borderTopWidth: 1, borderColor: colors.line, paddingTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}><Text kind="strong">{r.name}</Text><Text kind="small" tone="mute">{sourceOf(r)}</Text></View>
              <TextInput aria-label={`${r.name}, ${unit}`} editable={canWrite} inputMode="decimal" selectTextOnFocus maxLength={6} value={typed[r.id] ?? shown(r.max?.grams)} onChangeText={(text) => setTyped({ ...typed, [r.id]: text.replace(',', '.').replace(/[^\d.]/g, '') })} selectionColor={colors.link}
                style={{ width: 92, minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: canWrite ? colors.edge : 'transparent', paddingHorizontal: 14, textAlign: 'right', fontFamily: FONTS.bold, fontSize: 18, color: colors.ink, backgroundColor: canWrite ? colors.bg : colors.soft }} />
              <Text style={{ minWidth: 22 }}>{unit}</Text>
            </View>
            {r.twin && typed[r.id] === undefined && canWrite && <Button tone="text" label={t('records.twin', { load: weightText(r.twin.grams, plan.units) })} onPress={() => setTyped({ ...typed, [r.id]: shown(r.twin!.grams) })} />}
          </View>
        ))}
        {isWrong && <Note tone="err" text={t('records.wrong')} />}
        {error !== '' && <Note tone="err" text={error} />}
        {isSaved && !changed.length && <View role="status"><Note text={t('records.saved')} /></View>}
        {rows.length > 0 && canWrite && <Button label={t('records.save')} busy={isSaving} disabled={!changed.length || isWrong} onPress={async () => { if (await startSave(changed)) setTyped({}) }} />}
      </Pad>
    </Screen>
  )
}
