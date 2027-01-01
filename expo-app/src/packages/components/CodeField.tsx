import { useTranslation } from 'react-i18next'
import { Field } from '../ui/Field'

export const CodeField = ({ value, onChange, onDone }: { value: string; onChange: (code: string) => void; onDone?: () => void }) => {
  const { t } = useTranslation()
  return <Field label={t('signup.code')} value={value} onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus onSubmitEditing={onDone} />
}
