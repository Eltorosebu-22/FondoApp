import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import type { AppointmentInterface } from '../types/AppointmentInterface'
import { Pill } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme, type Colors } from '../ui/theme'
import { isLive, isSet, moveOf, statusOf } from '../utils/appointments'
import { dayNumber, longDay, monthShort, timeOf, today, weekdayName } from '../utils/dates'

export const AppointmentRow = ({ item, coach, onPress }: { item: AppointmentInterface; coach: string; onPress: () => void }) => {
  const { t } = useTranslation()
  const { colors, isDark } = useTheme()
  const day = today(new Date(item.startsAt))
  const status = statusOf(item)
  const isOver = !isLive(item) && ['scheduled', 'confirmed'].includes(status)
  const tag: { label: string; bg: keyof Colors; ink?: keyof Colors } | null = isOver ? null
    : moveOf(item) ? { label: t('appointments.moving'), bg: 'note' }
      : { label: t(`appointments.status.${status}`), ...(status === 'confirmed' ? { bg: 'ok', ink: 'okInk' } : ['scheduled', 'requested'].includes(status) ? { bg: 'note' } : { bg: 'err', ink: 'errInk' }) }
  const title = coach ? t('appointments.with', { title: item.title, name: coach }) : item.title
  const text = `${weekdayName(day)} ${timeOf(item.startsAt)}, ${item.place ?? t('today.video')}`
  const isBright = isSet(item) && !isDark
  return (
    <Pressable role="button" onPress={onPress} aria-label={[title, longDay(day), text, tag?.label].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.line, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ minWidth: 56, minHeight: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: isBright ? colors.surfaceDown : colors.soft }}>
        <Text kind="strong" maxFontSizeMultiplier={1.3} style={{ fontSize: 20 }}>{dayNumber(day)}</Text><Text kind="small" maxFontSizeMultiplier={1.3} style={{ lineHeight: 16 }}>{monthShort(day)}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}><Text kind="strong">{title}</Text><Text kind="small" tone="mute">{text}</Text>{tag && <Pill {...tag} />}</View>
    </Pressable>
  )
}
