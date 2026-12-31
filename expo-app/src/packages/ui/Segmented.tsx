import { Pressable, ScrollView, View } from 'react-native'
import { Text } from './Text'
import { GUTTER, useTheme } from './theme'

interface Props<T extends string> { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string }
export const Segmented = <T extends string>({ value, options, onChange, label }: Props<T>) => {
  const { colors } = useTheme()
  return (
    <View role="tablist" aria-label={label} style={{ flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.surface }}>
      {options.map((o) => (
        <Pressable key={o.value} role="tab" aria-selected={o.value === value} onPress={() => onChange(o.value)} style={{ flex: 1, minHeight: 44, paddingHorizontal: 6, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: o.value === value ? colors.primary : 'transparent' }}>
          <Text kind="strong" numberOfLines={1} maxFontSizeMultiplier={1.2} tone={o.value === value ? 'white' : 'ink'}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}
// Filtros en píldora, uno a la vez.
export const Chips = <T extends string>({ value, options, onChange, label }: Props<T>) => {
  const { colors } = useTheme()
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} role="tablist" aria-label={label} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: GUTTER }}>
      {options.map((o) => (
        <Pressable key={o.value} role="tab" aria-selected={o.value === value} onPress={() => onChange(o.value)} style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center', backgroundColor: o.value === value ? colors.primary : colors.surface }}>
          <Text kind="label" tone={o.value === value ? 'white' : 'ink'}>{o.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}
