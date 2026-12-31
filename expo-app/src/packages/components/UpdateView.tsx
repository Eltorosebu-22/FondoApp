import { useTranslation } from 'react-i18next'
import { Pad, Screen } from '../ui/Layout'
import { Logo } from '../ui/NavIcon'
import { Text } from '../ui/Text'

// Versión demasiado vieja (ADR-029). Lo pendiente sigue en el teléfono y se manda al actualizar.
export const UpdateView = () => {
  const { t } = useTranslation()
  return <Screen><Pad gap={16}><Logo /><Text kind="title">{t('update.title')}</Text><Text>{t('update.text')}</Text></Pad></Screen>
}
