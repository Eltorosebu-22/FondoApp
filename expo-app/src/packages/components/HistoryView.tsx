import { router } from 'expo-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { disciplineIcon } from '../constants/disciplines'
import { useHistoryStore } from '../hooks/useStore/useHistoryStore'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useQueueStore } from '../hooks/useStore/useQueueStore'
import { useRemovalStore } from '../hooks/useStore/useRemovalStore'
import type { DoneLogInterface } from '../types/HistoryInterface'
import { Button } from '../ui/Button'
import { Note, Pad, Row, Screen } from '../ui/Layout'
import { Logo } from '../ui/NavIcon'
import { Stats } from '../ui/Stats'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { addDays, monthName, shortDay, today, weekOf } from '../utils/dates'
import { pendingAsDone } from '../utils/history'
import { durationText } from '../utils/workout'
import { QueueNote } from './QueueNote'
import { UndoBar } from './UndoBar'

const dayOf = (instant: string) => today(new Date(instant))

export const HistoryView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { history, isLoading, error, startRead, startMore } = useHistoryStore()
  const { plan } = usePlanStore()
  const { pending } = useQueueStore()
  // Al llegar algo pendiente a la base, se vuelve a leer.
  useEffect(() => { const first = setTimeout(() => startRead(), 0); return () => clearTimeout(first) }, [startRead, pending.length])

  const waiting = pending.map((p) => pendingAsDone(p.log))
  const { removed, failed } = useRemovalStore()
  const isWaiting = (id: string) => waiting.some((w) => w.id === id)
  const logs = [...waiting, ...(history?.logs ?? []).filter((l) => !isWaiting(l.id) && l.id !== removed?.id)].sort((a, b) => b.completedAt.localeCompare(a.completedAt))
  const day = today()
  const week = weekOf(day, plan?.units.weekStart ?? 'monday')
  const news = waiting.filter((w) => !history?.logs.some((l) => l.id === w.id)).map((w) => ({ at: w.completedAt, seconds: w.seconds }))
  const all = [...(history?.recent ?? []).filter((r) => r.at !== removed?.completedAt), ...news].map((r) => ({ day: dayOf(r.at), seconds: r.seconds }))
  const month = all.filter((r) => r.day.slice(0, 7) === day.slice(0, 7))
  const time = month.reduce((sum, r) => sum + r.seconds, 0)
  const groups = [
    { title: t('history.week'), list: logs.filter((l) => dayOf(l.completedAt) >= week) },
    { title: t('history.lastWeek'), list: logs.filter((l) => dayOf(l.completedAt) < week && dayOf(l.completedAt) >= addDays(week, -7)) },
    { title: t('history.before'), list: logs.filter((l) => dayOf(l.completedAt) < addDays(week, -7)) },
  ].filter((g) => g.list.length)
  const describe = (l: DoneLogInterface) => [shortDay(dayOf(l.completedAt)), durationText(Math.max(1, Math.round(l.seconds / 60)) * 60_000), l.items.length < l.itemsTotal && t('history.part', { n: l.items.length, total: l.itemsTotal })].filter(Boolean).join(', ')

  return (
    <View style={{ flex: 1 }}><Screen bar onRefresh={() => startRead()} isLoading={isLoading}>
      <Pad gap={12}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
          <Logo />
          <Pressable role="button" onPress={() => router.push('/maximos')} style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 20, borderRadius: 999, justifyContent: 'center', backgroundColor: pressed ? colors.surfaceDown : colors.surface })}><Text kind="button" tone="link">{t('records.title')}</Text></Pressable>
        </View>
        <Text kind="title">{t('tabs.history')}</Text>
        {error !== '' && <Note text={error} />}
        {failed !== '' && <Note tone="err" text={t('history.notRemoved', { title: failed })} />}
        {history && <Stats list={[{ label: monthName(day), value: String(month.length) }, { label: t('history.trained'), value: time >= 3600 ? `${Math.round(time / 3600)} h` : `${Math.round(time / 60)} min` }, { label: t('history.week'), value: String(all.filter((r) => r.day >= week).length) }]} />}
        <QueueNote />
      </Pad>
      {groups.map((g) => (
        <Pad key={g.title}>
          <Text kind="subtitle" role="heading">{g.title}</Text>
          {g.list.map((l) => <Row key={l.id} icon={disciplineIcon(l.discipline ?? undefined)} title={l.title} text={describe(l)} tag={isWaiting(l.id) ? { label: t('history.waiting'), bg: 'note' } : l.rpe !== null ? { label: t('history.rpe', { n: l.rpe }) } : undefined} onPress={() => router.push({ pathname: '/hecha/[id]', params: { id: l.id } })} />)}
        </Pad>
      ))}
      <Pad gap={12}>
        {history && !logs.length && <Text tone="mute">{t('history.none')}</Text>}
        {history?.hasMore && <Button tone="soft" label={t('history.more')} busy={isLoading} onPress={startMore} />}
        {logs.length > 0 && <Text kind="small" tone="mute">{t('history.editable')}</Text>}
      </Pad>
    </Screen><UndoBar /></View>
  )
}
