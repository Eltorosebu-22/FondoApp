import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import type { UnitsInterface } from '../types/SessionInterface'
import type { MaxOffer } from '../types/TrainingInterface'
import { Icon } from '../ui/Icon'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { weightText } from '../utils/workout'

interface Props { offers: MaxOffer[]; accepted: string[]; units: UnitsInterface; onToggle: (exerciseId: string) => void }
// Se propone; solo se guarda lo que la persona marca (ADR-049).
export const MaxOffers = ({ offers, accepted, units, onToggle }: Props) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  return (
    <View style={{ gap: 8 }}>
      <Text kind="subtitle" role="heading">{t('maxes.title', { count: offers.length })}</Text>
      <Text tone="mute">{t('maxes.text')}</Text>
      {offers.map((o) => {
        const isOn = accepted.includes(o.exerciseId)
        return (
          <Pressable key={o.exerciseId} role="checkbox" aria-checked={isOn} aria-label={t('maxes.accept', { name: o.name, load: weightText(o.grams, units) })} onPress={() => onToggle(o.exerciseId)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, padding: 14, borderRadius: 24, backgroundColor: colors.soft }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: isOn ? 0 : 2, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: isOn ? colors.primary : colors.bg }}>{isOn && <Icon name="check" size={16} color={colors.white} />}</View>
            <View style={{ flex: 1 }}><Text kind="strong">{o.name}</Text><Text kind="small" tone="mute">{o.before ? t('maxes.before', { load: weightText(o.before, units) }) : t('maxes.first')}</Text></View>
            <Text kind="wide" style={{ fontSize: 19, lineHeight: 24 }}>{weightText(o.grams, units)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
