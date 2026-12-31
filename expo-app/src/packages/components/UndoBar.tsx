import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AccessibilityInfo, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRemovalStore } from '../hooks/useStore/useRemovalStore'
import { TAB_BAR } from '../ui/Layout'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

export const UndoBar = () => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { bottom } = useSafeAreaInsets()
  const { removed, startUndo } = useRemovalStore()
  const id = removed?.id
  useEffect(() => { if (id) AccessibilityInfo.announceForAccessibility(t('history.removed')) }, [id, t])
  if (!removed) return null
  return (
    <View role="status" style={{ position: 'absolute', left: 14, right: 14, bottom: Math.max(bottom, 14) + TAB_BAR + 10, maxWidth: 520, marginHorizontal: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingLeft: 20, paddingRight: 6, borderRadius: 28, backgroundColor: colors.night, borderWidth: 1, borderColor: colors.nightDown }}>
      <Text kind="strong" tone="white" style={{ flex: 1 }}>{t('history.removed')}</Text>
      <Pressable role="button" onPress={startUndo} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}><Text kind="button" tone="now">{t('history.undo')}</Text></Pressable>
    </View>
  )
}
