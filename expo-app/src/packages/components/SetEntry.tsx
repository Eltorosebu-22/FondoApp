import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import type { MaxInterface } from '../types/PlanInterface'
import type { UnitsInterface } from '../types/SessionInterface'
import type { SetValues } from '../types/TrainingInterface'
import type { ItemInterface } from '../types/WorkoutInterface'
import { Button } from '../ui/Button'
import { NumberStep } from '../ui/NumberStep'
import { Pyramid } from '../ui/Pyramid'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { amountMeasure, loadMeasure, setCount, setText, targetOf, type Measure } from '../utils/training'
import { amountText, loadText, maxOf, setLines } from '../utils/workout'

interface Props { item: ItemInterface; title: string; units: UnitsInterface; maxes: MaxInterface[]; sets: SetValues[]; isLast: boolean }
export const SetEntry = ({ item, title, units, maxes, sets, isLast }: Props) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { training, startSets, startDropSet, startRest } = useTrainingStore()
  const total = setCount(item)
  const [editing, setEditing] = useState<number | null>(null)
  const index = editing ?? sets.length
  const target = targetOf(item, index, maxes, units)
  // Con series iguales, la siguiente empieza con la carga que de verdad usó en la anterior.
  const last = sets[sets.length - 1]
  const [values, setValues] = useState<SetValues>(() => (last && !item.set_list ? { ...target, ...(last.load_g !== undefined && { load_g: last.load_g }), ...(last.load_level !== undefined && { load_level: last.load_level }) } : target))
  const isFull = sets.length >= total && editing === null
  const amount = amountMeasure(item, target, units)
  const load = loadMeasure(item, index, units)
  const mode = item.set_list?.[index]?.load?.mode ?? item.load?.mode ?? 'total'
  const line = item.set_list ? setLines(item, units, maxOf(maxes, item.exercise_id))[index] : [amountText(item, units), loadText(item.load, units, maxOf(maxes, item.exercise_id))].filter(Boolean).join(', ')

  const change = (m: Measure, shown: number | undefined) => setValues((v) => {
    const next = { ...v }
    delete next[m.field]
    if (m.field === 'load_g') delete next.weight_mode
    return shown === undefined ? next : { ...next, [m.field]: Math.round(shown * m.size), ...(m.field === 'load_g' && { weight_mode: mode }) }
  })
  const step = (m: Measure) => {
    const raw = values[m.field]
    const label = m.field === 'load_g' && mode !== 'total' ? `${t(`measures.${m.label}`)} ${t(`measures.${mode}`)}` : t(`measures.${m.label}`)
    return <NumberStep key={m.field} label={label} jump={m.jump} max={m.max} value={raw === undefined ? undefined : Number((raw / m.size).toFixed(2))} onChange={(shown) => change(m, shown)} />
  }
  const save = () => {
    startSets(item.key, index, [values])
    setEditing(null)
    // Al corregir no se descansa, ni después de la última serie de la rutina.
    if (editing === null && !training?.edit && !(isLast && index + 1 >= total)) startRest(item.rest_ms ?? item.rest_after_ms ?? 0)
  }
  const pick = (i: number) => { setEditing(i); setValues(sets[i]) }

  return (
    <View style={{ gap: 12 }}>
      <View style={{ borderRadius: 28, padding: 20, backgroundColor: colors.primary }}>
        <Text kind="wide" tone="white" role="heading">{title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text kind="strong" tone="white">{isFull ? t('train.allSets', { count: total }) : total === 1 ? line : t('train.setOf', { n: index + 1, total })}{!isFull && item.set_list?.[index]?.kind === 'warmup' ? `, ${t('train.warmup')}` : ''}</Text>
            {total > 1 && line && <Text kind="small" tone="white">{t('train.goal', { goal: line })}</Text>}
          </View>
          {total > 1 && total <= 8 && <Pyramid total={total} done={sets.length} />}
        </View>
      </View>
      {!isFull && <>
        {(load || amount) && <View style={{ borderRadius: 28, padding: 15, gap: 18, backgroundColor: colors.soft }}>{load && step(load)}{amount && step(amount)}</View>}
        <Button tone="now" label={editing !== null ? t('train.fix', { n: index + 1 }) : t(total === 1 ? 'train.save' : 'train.saveSet', { n: index + 1 })} onPress={save} />
        {editing !== null && <Button tone="text" label={t('train.removeSet', { n: index + 1 })} onPress={() => { startDropSet(item.key, index); setEditing(null) }} />}
        {editing !== null ? <Button tone="text" label={t('train.cancelFix')} onPress={() => { setEditing(null); setValues(target) }} />
          : <Button tone="text" label={t('train.all')} onPress={() => startSets(item.key, sets.length, Array.from({ length: total - sets.length }, (_, i) => targetOf(item, sets.length + i, maxes, units)))} />}
      </>}
      {sets.map((set, i) => ({ set, i })).reverse().map(({ set, i }) => (
        <Pressable key={i} role="button" aria-label={`${t('exercise.set', { n: i + 1 })}, ${setText(set, units)}. ${t('train.edit')}`} onPress={() => pick(i)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, borderBottomWidth: 1, borderColor: colors.line }}>
          <Text>{total === 1 ? t('today.done') : t('exercise.set', { n: i + 1 })}</Text>
          <Text kind="strong" style={{ flex: 1, textAlign: 'right' }}>{setText(set, units) || t('today.done')}</Text>
          <Text kind="label" tone="link">{t('train.edit')}</Text>
        </Pressable>
      ))}
    </View>
  )
}
