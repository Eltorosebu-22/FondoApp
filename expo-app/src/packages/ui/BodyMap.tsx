import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Path, Svg } from 'react-native-svg'
import { BODY } from './bodyMap.data'
import { Text } from './Text'

export const FELT_COLORS = ['#5F6CA8', '#F6B0A8', '#FF8A7C', '#FF4A38']
// El dibujo siempre va con una lista en palabras (brand.md §4).
export const Muscles = ({ list }: { list: { zone: string; level: number; sets?: number }[] }) => {
  const { t } = useTranslation()
  const levels = Object.fromEntries(list.map((m) => [m.zone, m.level]))
  if (!list.length) return <Text tone="mute">{t('workout.noMuscles')}</Text>
  return (
    <View style={{ gap: 12 }}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, borderRadius: 28, padding: 20, backgroundColor: '#0E1638' }}>
        {[BODY.front, BODY.back].map((view, i) => (
          <Svg key={i} width={130} height={258} viewBox="-4 0 288 570" fill="none" strokeLinecap="round">
            {Object.entries(view).map(([zone, d]) => {
              const level = levels[zone] ?? 0
              return <Path key={zone} d={d} stroke={zone === 'outline' ? '#C3CCF2' : FELT_COLORS[level]} strokeWidth={zone === 'outline' ? 2.2 : level ? 3.6 : 2} />
            })}
          </Svg>
        ))}
      </View>
      {list.map((m) => (
        <View key={m.zone} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>{t(`zones.${m.zone}`)}</Text><Text kind="strong">{m.sets === undefined ? t(m.level > 1 ? 'workout.main' : 'workout.helps') : t('workout.sets', { count: m.sets })}</Text></View>
      ))}
    </View>
  )
}
