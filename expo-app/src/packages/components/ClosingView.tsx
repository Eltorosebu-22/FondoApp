import { useTranslation } from 'react-i18next'
import { useAccountStore } from '../hooks/useStore/useAccountStore'
import { useSessionStore } from '../hooks/useStore/useSessionStore'
import { Button } from '../ui/Button'
import { Note, Pad, Screen } from '../ui/Layout'
import { Logo } from '../ui/NavIcon'
import { Text } from '../ui/Text'
import { longDay, today } from '../utils/dates'

// Cerró su cuenta y todavía está a tiempo (ADR-088). No hay nada más que hacer aquí.
export const ClosingView = () => {
  const { t } = useTranslation()
  const { closesAt, isSaving, error, startReopen } = useAccountStore()
  const { startLogout } = useSessionStore()
  return (
    <Screen>
      <Pad gap={16}>
        <Logo />
        <Text kind="title">{t('closing.closedTitle')}</Text>
        <Text>{t('closing.closedText', { date: closesAt ? longDay(today(new Date(closesAt))).toLowerCase() : '' })}</Text>
        {error !== '' && <Note tone="err" text={error} />}
        <Button label={t('closing.reopen')} busy={isSaving} onPress={startReopen} />
        <Button tone="text" label={t('account.logout')} onPress={startLogout} />
      </Pad>
    </Screen>
  )
}
