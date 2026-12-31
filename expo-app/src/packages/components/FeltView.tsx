import { StatusBar } from 'expo-status-bar'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import { FELT_COLORS } from '../ui/BodyMap'
import { BodyPicker, zonesOf, type Side } from '../ui/BodyPicker'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Pad, Screen } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { goBack } from '../utils/navigation'

const GLASS = 'rgba(255,255,255,.12)'
// Zonas que el dibujo todavía no tiene: se marcan por nombre.
const EXTRA: Record<Side, string[]> = { front: ['neck', 'forearms', 'hips', 'shins'], back: [] }

export const FeltView = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { bottom } = useSafeAreaInsets()
  const { training, startFelt } = useTrainingStore()
  const [side, setSide] = useState<Side>('front')
  const [zone, setZone] = useState<string | null>(null)
  if (!training) return <Screen><Pad gap={12}><Text kind="title">{t('train.noneTitle')}</Text><Button label={t('back')} onPress={goBack} /></Pad></Screen>
  const felt = training.felt ?? {}
  const level = zone ? felt[zone] ?? 0 : 0
  return (
    <View style={{ flex: 1, backgroundColor: colors.night }}>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        <Screen color={colors.night}>
          <Pad gap={16}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable role="button" aria-label={t('back')} onPress={goBack} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: GLASS }}><Icon name="left" size={18} color={colors.white} /></Pressable>
              <Text kind="wide" tone="white" role="heading" style={{ flex: 1 }}>{t('felt.title')}</Text>
            </View>
            <BodyPicker side={side} felt={felt} selected={zone} onPick={setZone} />
            <View role="tablist" aria-label={t('felt.side')} style={{ flexDirection: 'row', alignSelf: 'center', padding: 4, borderRadius: 999, backgroundColor: GLASS }}>
              {(['front', 'back'] as const).map((s) => <Pressable key={s} role="tab" aria-selected={s === side} onPress={() => { setSide(s); setZone(null) }} style={{ minHeight: 44, paddingHorizontal: 22, borderRadius: 999, justifyContent: 'center', backgroundColor: s === side ? colors.white : 'transparent' }}><Text kind="strong" tone={s === side ? 'night' : 'white'}>{t(`felt.${s}`)}</Text></Pressable>)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[...zonesOf(side), ...EXTRA[side]].map((z) => {
                const on = felt[z] ?? 0
                return <Pressable key={z} role="button" aria-pressed={z === zone} onPress={() => setZone(z)} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 2, borderColor: z === zone ? colors.white : 'transparent', justifyContent: 'center', backgroundColor: on ? FELT_COLORS[on] : GLASS }}><Text kind="label" tone={on ? 'night' : 'white'}>{t(`zones.${z}`)}{on ? `, ${t(`felt.levels.${on}`).toLowerCase()}` : ''}</Text></Pressable>
              })}
            </View>
          </Pad>
        </Screen>
      </View>
      <View style={{ gap: 10, paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(bottom, 16), width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        {zone && <>
          <Text kind="subtitle" tone="white">{t('felt.howMuch', { zone: t(`zones.${zone}`) })}</Text>
          <View role="radiogroup" aria-label={t('felt.howMuch', { zone: t(`zones.${zone}`) })} style={{ flexDirection: 'row', gap: 6 }}>
            {[0, 1, 2, 3].map((n) => <Pressable key={n} role="radio" aria-checked={n === level} onPress={() => startFelt(zone, n)} style={{ flex: 1, minHeight: 52, paddingHorizontal: 4, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: n === level ? (n ? FELT_COLORS[n] : colors.white) : GLASS }}><Text kind="label" maxFontSizeMultiplier={1.3} tone={n === level ? 'night' : 'white'} style={{ textAlign: 'center' }}>{t(`felt.levels.${n}`)}</Text></Pressable>)}
          </View>
        </>}
        <Button tone="now" label={t('felt.done')} onPress={goBack} />
      </View>
    </View>
  )
}
