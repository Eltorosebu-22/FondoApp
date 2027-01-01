import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, RefreshControl, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { goBack } from '../utils/navigation'
import { RoundButton } from './Button'
import { Icon } from './Icon'
import { NavIcon, type NavIconName } from './NavIcon'
import { Text } from './Text'
import { GUTTER, useTheme, type Colors } from './theme'

export const TAB_BAR = 68
// Pantalla con scroll. `top`: false cuando la portada llega hasta arriba. `bar`: deja lugar a la barra de abajo.
export const Screen = ({ children, top = true, bar = false, onRefresh, isLoading = false, color }: { children: ReactNode; color?: string; top?: boolean; bar?: boolean; onRefresh?: () => void; isLoading?: boolean }) => {
  const { colors } = useTheme()
  const inset = useSafeAreaInsets()
  return (
    <ScrollView style={{ flex: 1, backgroundColor: color ?? colors.bg }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: top ? inset.top + 8 : 0, paddingBottom: inset.bottom + (bar ? TAB_BAR + 40 : 24), gap: 16 }}
      refreshControl={onRefresh && <RefreshControl refreshing={isLoading} onRefresh={onRefresh} tintColor={colors.link} />}>
      {children}
    </ScrollView>
  )
}
// Pantalla a la que se entra desde otra: volver, título y contenido.
export const Page = ({ title, text, children }: { title: string; text?: string; children: ReactNode }) => {
  const { t } = useTranslation()
  return (
    <Screen>
      <Pad gap={16}>
        <View style={{ marginLeft: -12 }}><RoundButton icon="left" label={t('back')} onPress={goBack} /></View>
        <View><Text kind="title">{title}</Text>{text && <Text tone="mute">{text}</Text>}</View>
        {children}
      </Pad>
    </Screen>
  )
}
export const Pad = ({ children, gap = 0 }: { children: ReactNode; gap?: number }) => <View style={{ paddingHorizontal: GUTTER, gap }}>{children}</View>

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
export const Avatar = ({ name, size = 44, now = false }: { name: string; size?: number; now?: boolean }) => {
  const { colors } = useTheme()
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: now ? colors.now : colors.surface }}>
      <Text kind="strong" maxFontSizeMultiplier={1} style={{ fontSize: size > 40 ? 16 : 12, lineHeight: size > 40 ? 20 : 16, color: now ? colors.night : colors.link }}>{initials(name)}</Text>
    </View>
  )
}
export const Pill = ({ label, bg = 'surface', ink = 'ink', icon }: { label: string; bg?: keyof Colors; ink?: keyof Colors; icon?: NavIconName }) => {
  const { colors } = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, backgroundColor: colors[bg] }}>
      {icon && <NavIcon name={icon} size={16} color={colors[ink]} accent={colors.primary} />}
      <Text kind="label" tone={ink}>{label}</Text>
    </View>
  )
}
export const Note = ({ title, text, tone = 'note' }: { title?: string; text: string; tone?: 'note' | 'err' }) => {
  const { colors } = useTheme()
  const ink = tone === 'err' ? 'errInk' : 'ink'
  return (
    <View role={tone === 'err' ? 'alert' : undefined} style={{ borderRadius: 24, paddingHorizontal: 18, paddingVertical: 14, backgroundColor: colors[tone] }}>
      {title && <Text kind="strong" tone={ink}>{title}</Text>}
      <Text tone={ink}>{text}</Text>
    </View>
  )
}
interface RowProps { icon: NavIconName; title: string; text: string; badge?: string; tag?: { label: string; bg?: keyof Colors }; onPress?: () => void }
export const Row = ({ icon, title, text, badge, tag, onPress }: RowProps) => {
  const { colors } = useTheme()
  return (
    <Pressable role={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} aria-label={onPress && [title, text, badge, tag?.label].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
      <View aria-hidden style={{ width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><NavIcon name={icon} size={28} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text kind="strong">{title}</Text>
        <Text kind="small" tone="mute">{text}</Text>
        {badge && <Pill label={badge} bg="ok" ink="okInk" />}
      </View>
      {tag && <View><Pill label={tag.label} bg={tag.bg} /></View>}
      {onPress && <Icon name="right" size={18} color={colors.mute} />}
    </Pressable>
  )
}
