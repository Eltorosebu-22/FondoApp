import { ActivityIndicator, Pressable, type PressableProps } from 'react-native'
import { Icon, type IconName } from './Icon'
import { Text } from './Text'
import { useTheme, type Colors } from './theme'

const TONES: Record<string, { bg: keyof Colors | null; down: keyof Colors | null; ink: keyof Colors; edge?: keyof Colors }> = {
  primary: { bg: 'primary', down: 'primaryDown', ink: 'white' },
  now: { bg: 'now', down: 'nowDown', ink: 'night' },
  soft: { bg: 'surface', down: 'surfaceDown', ink: 'ink' },
  text: { bg: null, down: 'surface', ink: 'link' },
}
interface Props extends Omit<PressableProps, 'children' | 'style'> { label: string; tone?: keyof typeof TONES; icon?: IconName; busy?: boolean }
export const Button = ({ label, tone = 'primary', icon, busy = false, disabled, ...props }: Props) => {
  const { colors } = useTheme()
  const look = TONES[tone]
  const isOff = Boolean(disabled)
  const ink = isOff ? colors.offInk : colors[look.ink]
  return (
    <Pressable role="button" aria-label={label} aria-busy={busy} disabled={isOff || busy} {...props} style={({ pressed }) => ({
      minHeight: 56, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
      backgroundColor: isOff ? colors.off : pressed && look.down ? colors[look.down] : look.bg ? colors[look.bg] : 'transparent',
    })}>
      {busy ? <ActivityIndicator color={ink} /> : icon && <Icon name={icon} size={16} color={ink} />}
      <Text kind="button" style={{ color: ink, flexShrink: 1, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  )
}
export const RoundButton = ({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) => {
  const { colors } = useTheme()
  return (
    <Pressable role="button" aria-label={label} onPress={onPress} hitSlop={6} style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surface : colors.bg })}>
      <Icon name={icon} size={18} />
    </Pressable>
  )
}
