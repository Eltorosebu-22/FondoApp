import { useState } from 'react'
import { Pressable, TextInput, View, type TextInputProps } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Text } from './Text'
import { Icon } from './Icon'
import { FONTS, useTheme } from './theme'

export const Field = ({ label, hint, hidden = false, ...props }: TextInputProps & { label: string; hint?: string; hidden?: boolean }) => {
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
      {hint && <Text kind="small" tone="mute">{hint}</Text>}
    </View>
  )
}
export const CheckField = ({ label, checked, onCheck }: { label: string; checked: boolean; onCheck: (checked: boolean) => void }) => {
  const { colors } = useTheme()
  return (
    <Pressable role="checkbox" aria-checked={checked} aria-label={label} onPress={() => onCheck(!checked)} style={{ flexDirection: 'row', gap: 12, minHeight: 48, alignItems: 'flex-start' }}>
      <View style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: checked ? colors.primary : colors.edge, backgroundColor: checked ? colors.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{checked && <Icon name="check" size={16} color={colors.white} />}</View>
      <Text style={{ flex: 1 }}>{label}</Text>
    </Pressable>
  )
}
// Escoger una entre pocas opciones, cada una con su explicación.
export const Choice = <T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: { value: T; label: string; text?: string }[]; onChange: (value: T) => void }) => {
  const { colors } = useTheme()
  return (
    <View role="radiogroup" aria-label={label} style={{ gap: 8 }}>
      <Text kind="subtitle" role="heading">{label}</Text>
      {options.map((o) => (
        <Pressable key={o.value} role="radio" aria-checked={o.value === value} aria-label={[o.label, o.text].filter(Boolean).join(', ')} onPress={() => onChange(o.value)} style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 18, borderWidth: 2, borderColor: o.value === value ? colors.primary : 'transparent', backgroundColor: colors.surface }}>
          <View style={{ flex: 1 }}><Text kind="strong">{o.label}</Text>{o.text && <Text kind="small" tone="mute">{o.text}</Text>}</View>
          {o.value === value && <Icon name="check" size={20} color={colors.link} />}
        </Pressable>
      ))}
    </View>
  )
}
