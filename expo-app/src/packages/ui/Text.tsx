import { Text as Base, type TextProps, type TextStyle } from 'react-native'
import { FONTS, useTheme, type Colors } from './theme'

const KINDS = {
  title: { fontFamily: FONTS.wide, fontSize: 34, lineHeight: 38, letterSpacing: -1 },
  wide: { fontFamily: FONTS.wide, fontSize: 24, lineHeight: 28, letterSpacing: -0.6 },
  subtitle: { fontFamily: FONTS.bold, fontSize: 20, lineHeight: 26 },
  button: { fontFamily: FONTS.bold, fontSize: 17, lineHeight: 24 },
  strong: { fontFamily: FONTS.bold, fontSize: 16, lineHeight: 24 },
  body: { fontFamily: FONTS.regular, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: FONTS.semi, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20 },
} satisfies Record<string, TextStyle>

export interface AppTextProps extends TextProps { kind?: keyof typeof KINDS; tone?: keyof Colors }
// Respeta el tamaño de letra del teléfono; los títulos anchos crecen menos para no partirse.
export const Text = ({ kind = 'body', tone = 'ink', style, ...props }: AppTextProps) => {
  const { colors } = useTheme()
  const isWide = kind === 'title' || kind === 'wide'
  return <Base role={kind === 'title' ? 'heading' : undefined} maxFontSizeMultiplier={isWide ? 1.4 : 2} {...props} style={[KINDS[kind], { color: colors[tone] }, style]} />
}
