import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { useQueueStore } from '../hooks/useStore/useQueueStore'
import { Button } from '../ui/Button'
import { Note } from '../ui/Layout'

// Lo que falta por llegar al coach. Un rechazo se explica y la persona decide.
export const QueueNote = () => {
  const { t } = useTranslation()
  const { pending, startRetry, startDrop } = useQueueStore()
  const [asking, setAsking] = useState<string | null>(null)
  const waiting = pending.filter((p) => p.error === null)
  return (
    <>
      {waiting.length > 0 && <Note title={t('queue.waiting', { count: waiting.length })} text={t('queue.waitingText')} />}
      {pending.filter((p) => p.error !== null).map((p) => (
        <View key={p.log.id} style={{ gap: 8 }}>
          <Note tone="err" title={t(p.isSent ? 'queue.maxFailed' : 'queue.failed', { title: p.log.title })} text={`${p.error}. ${t(asking === p.log.id ? (p.isSent ? 'queue.maxDropAsk' : 'queue.dropAsk') : p.isSent ? 'queue.maxFailedText' : 'queue.failedText')}`} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label={t(asking === p.log.id ? 'finish.keep' : 'queue.retry')} tone="soft" onPress={() => (asking === p.log.id ? setAsking(null) : startRetry(p.log.id))} /></View>
            <View style={{ flex: 1 }}><Button label={t(asking === p.log.id ? 'queue.dropYes' : 'queue.drop')} tone="text" onPress={() => (asking === p.log.id ? startDrop(p.log.id) : setAsking(p.log.id))} /></View>
          </View>
        </View>
      ))}
    </>
  )
}
