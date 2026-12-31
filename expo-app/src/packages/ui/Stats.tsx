import { View } from 'react-native'
import { Text } from './Text'
import { useTheme } from './theme'

export const Stats = ({ list }: { list: { label: string; value: string }[] }) => {
  const { colors } = useTheme()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.map((s) => <View key={s.label} style={{ flexGrow: 1, flexBasis: '30%', padding: 14, borderRadius: 24, backgroundColor: colors.soft }}><Text kind="small" tone="mute">{s.label}</Text><Text kind="wide" style={{ fontSize: 19, lineHeight: 24 }}>{s.value}</Text></View>)}
    </View>
  )
}
