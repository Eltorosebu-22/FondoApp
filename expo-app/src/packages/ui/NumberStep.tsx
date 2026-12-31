import { useState } from 'react'
import { Pressable, TextInput, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'
import { Text } from './Text'
import { FONTS, useTheme } from './theme'

interface Props { label: string; value: number | undefined; jump: number; max: number; onChange: (value: number | undefined) => void }
const tidy = (n: number) => Number(n.toFixed(2))
// Con botones o escribiendo el número. Vacío = no se anota.
export const NumberStep = ({ label, value, jump, max, onChange }: Props) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const [typed, setTyped] = useState<string | null>(null)
  const move = (by: number) => { setTyped(null); onChange(tidy(Math.min(max, Math.max(0, (value ?? 0) + by)))) }
  const type = (text: string) => {
    const clean = text.replace(',', '.').replace(/[^\d.]/g, '').slice(0, 7)
    const number = Number(clean)
    setTyped(clean)
    onChange(clean === '' || Number.isNaN(number) ? undefined : Math.min(max, jump % 1 ? number : Math.round(number)))
  }
  const button = (icon: 'minus' | 'plus', by: number) => (
    <Pressable role="button" aria-label={t(by < 0 ? 'train.less' : 'train.more', { label })} onPress={() => move(by)}
      style={({ pressed }) => ({ width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: colors.edge, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.surface : colors.bg })}>
      <Icon name={icon} size={22} color={colors.link} />
    </Pressable>
  )
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {button('minus', -jump)}
      <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
        <TextInput aria-label={label} value={typed ?? (value === undefined ? '' : String(value))} placeholder="–" placeholderTextColor={colors.mute} onChangeText={type} onBlur={() => setTyped(null)} inputMode={jump % 1 ? 'decimal' : 'numeric'} selectTextOnFocus maxFontSizeMultiplier={1.2}
          style={{ width: '100%', padding: 0, textAlign: 'center', fontFamily: FONTS.wide, fontSize: 40, lineHeight: 48, height: 50, color: colors.ink, outlineWidth: 0 }} />
        <Text kind="small" tone="mute" aria-hidden>{label}</Text>
      </View>
      {button('plus', jump)}
    </View>
  )
}
