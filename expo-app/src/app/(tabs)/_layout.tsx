import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TAB_BAR } from '@/packages/ui/Layout'
import { NavIcon, type NavIconName } from '@/packages/ui/NavIcon'
import { Text } from '@/packages/ui/Text'
import { useTheme } from '@/packages/ui/theme'

type Props = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: NavIconName; label: string }
const TabButton = ({ icon, label, isFocused, ...props }: Props) => {
  const { colors } = useTheme()
  return (
    <Pressable {...props} role="tab" aria-selected={isFocused} aria-label={label} style={{ flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: isFocused ? colors.primary : 'transparent' }}>
      <NavIcon name={icon} color={isFocused ? colors.white : colors.ink} accent={isFocused ? colors.now : colors.link} />
      <Text kind="label" maxFontSizeMultiplier={1.2} tone={isFocused ? 'white' : 'ink'} style={{ lineHeight: 18 }}>{label}</Text>
    </Pressable>
  )
}

export default function TabsLayout() {
  const { t } = useTranslation()
  const { colors, isDark } = useTheme()
  const { bottom } = useSafeAreaInsets()
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <View role="tablist" aria-label={t('tabs.label')} style={{
          position: 'absolute', left: 14, right: 14, bottom: Math.max(bottom, 14), height: TAB_BAR, padding: 6, borderRadius: 34, flexDirection: 'row', gap: 2,
          maxWidth: 520, marginHorizontal: 'auto', backgroundColor: colors.bar, borderWidth: 1, borderColor: isDark ? '#2b3768' : 'rgba(14,22,56,.08)', boxShadow: '0 10px 30px rgba(14,22,56,.22)',
        }}>
          <TabTrigger name="hoy" href="/" asChild><TabButton icon="home" label={t('tabs.today')} /></TabTrigger>
          <TabTrigger name="rutinas" href="/rutinas" asChild><TabButton icon="workouts" label={t('tabs.workouts')} /></TabTrigger>
          <TabTrigger name="historial" href="/historial" asChild><TabButton icon="calendar" label={t('tabs.history')} /></TabTrigger>
        </View>
      </TabList>
    </Tabs>
  )
}
