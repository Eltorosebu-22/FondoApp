import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AccessibilityInfo, Pressable, Vibration, View } from 'react-native'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

const TAG = 'descanso'
// Si volvió a la app mucho después de que terminó el descanso, ya no se avisa.
const LATE_MS = 3000

// Cuenta regresiva entre series. La pantalla no se apaga mientras corre: con el teléfono bloqueado no podría vibrar.
export const RestBar = ({ until }: { until: number }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { startRest } = useTrainingStore()
  const [left, setLeft] = useState(() => Math.max(0, until - Date.now()))

  useEffect(() => {
    activateKeepAwakeAsync(TAG).catch(() => undefined)
    const timer = setInterval(() => {
      const now = Date.now()
      if (now < until) return setLeft(until - now)
      clearInterval(timer)
      if (now - until < LATE_MS) {
        Vibration.vibrate(400)
        AccessibilityInfo.announceForAccessibility(t('rest.over'))
      }
      startRest(0)
    }, 250)
    return () => { clearInterval(timer); deactivateKeepAwake(TAG).catch(() => undefined) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo se reinicia con otro descanso.
  }, [until])

  const s = Math.ceil(left / 1000)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingLeft: 20, paddingRight: 6, borderRadius: 28, backgroundColor: colors.night, borderWidth: 1, borderColor: colors.nightDown }}>
      <Text kind="strong" tone="white">{t('rest.title')}</Text>
      <Text kind="wide" tone="now" role="timer" style={{ flex: 1, fontVariant: ['tabular-nums'] }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</Text>
      <Pressable role="button" onPress={() => startRest(0)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}><Text kind="button" tone="white">{t('rest.skip')}</Text></Pressable>
    </View>
  )
}
