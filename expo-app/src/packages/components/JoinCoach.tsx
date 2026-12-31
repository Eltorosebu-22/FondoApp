import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { Button } from '../ui/Button'
import { Field } from '../ui/Field'
import { Note } from '../ui/Layout'
import { Text } from '../ui/Text'

export const JoinCoach = ({ another = false }: { another?: boolean }) => {
  const { t } = useTranslation()
  const { isJoining, joinError, startJoin } = usePlanStore()
  const [code, setCode] = useState('')
  return (
    <>
      <Text kind="subtitle">{t(another ? 'join.another' : 'join.title')}</Text>
      <Text tone="mute">{t('join.text')}</Text>
      <Field label={t('join.code')} value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} autoComplete="off" />
      {joinError !== '' && <Note tone="err" text={joinError} />}
      <Button label={t('join.submit')} busy={isJoining} disabled={code.trim().length < 4} onPress={() => startJoin(code)} />
    </>
  )
}
