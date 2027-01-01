import { useTranslation } from 'react-i18next'
import { View } from 'react-native'
import { Button } from '../ui/Button'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

// Permiso expreso para datos sensibles (ADR-088). Las dos respuestas pesan lo mismo a propósito.
export const ConsentAsk = ({ coach, onAnswer }: { coach: string; onAnswer: (granted: boolean) => void }) => {
  const { t } = useTranslation()
  const { colors } = useTheme()
  return (
    <View style={{ gap: 12, padding: 18, borderRadius: 24, backgroundColor: colors.note }}>
      <Text kind="subtitle" role="heading">{t('consent.title')}</Text>
      <Text>{t('consent.text')}</Text>
      <Text>{coach ? t('consent.who', { name: coach }) : t('consent.whoNoName')}</Text>
      <Button label={t('consent.yes')} onPress={() => onAnswer(true)} />
      <Button label={t('consent.no')} onPress={() => onAnswer(false)} />
    </View>
  )
}
