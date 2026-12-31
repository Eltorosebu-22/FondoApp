import { useState } from 'react'
import { Pressable, TextInput, View, type TextInputProps } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Text } from './Text'
import { FONTS, useTheme } from './theme'

export const Field = ({ label, hidden = false, ...props }: TextInputProps & { label: string; hidden?: boolean }) => {
  const { colors } = useTheme()
  const { t } = useTranslation()
  const [isFocused, setIsFocused] = useState(false)
  const [isShown, setIsShown] = useState(false)
  return (
    <View style={{ gap: 6 }}>
      <Text kind="label" aria-hidden>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: isFocused ? 2 : 1, padding: isFocused ? 0 : 1, borderColor: isFocused ? colors.link : colors.edge, backgroundColor: colors.bg }}>
        <TextInput aria-label={label} secureTextEntry={hidden && !isShown} onFocus={() => setIsFocused(true)} onBlur={() => setIsFocused(false)} selectionColor={colors.link} {...props}
          style={{ flex: 1, minWidth: 0, minHeight: props.multiline ? 104 : 52, paddingHorizontal: 16, ...(props.multiline && { paddingVertical: 14, textAlignVertical: 'top' }), fontFamily: FONTS.regular, fontSize: 16, color: colors.ink, outlineWidth: 0, outlineStyle: 'none' as 'solid' }} />
        {hidden && <Pressable role="button" aria-label={t(isShown ? 'login.hide' : 'login.show')} onPress={() => setIsShown(!isShown)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 }}><Text kind="label" tone="link">{t(isShown ? 'login.hideShort' : 'login.showShort')}</Text></Pressable>}
      </View>
    </View>
  )
}
