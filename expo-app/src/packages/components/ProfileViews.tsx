import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAccountStore } from '../hooks/useStore/useAccountStore'
import { usePlanStore } from '../hooks/useStore/usePlanStore'
import { useTrainingStore } from '../hooks/useStore/useTrainingStore'
import type { UnitsInterface } from '../types/SessionInterface'
import { Button } from '../ui/Button'
import { Choice, Field } from '../ui/Field'
import { Note, Page } from '../ui/Layout'
import { Text } from '../ui/Text'
import { PhoneForm } from './PhoneForm'

export const DataView = () => {
  const { t } = useTranslation()
  const { plan } = usePlanStore()
  const { user, isSaving, isSaved, error, startProfile } = useAccountStore()
  const [draft, setDraft] = useState<string | null>(null)
  const name = draft ?? plan?.name ?? ''
  return (
    <Page title={t('account.data')}>
      <Field label={t('account.name')} value={name} onChangeText={setDraft} maxLength={120} autoComplete="name" textContentType="name" />
      <Field label={t('account.email')} hint={t('account.emailNote')} value={user?.email ?? ''} readOnly />
      {error !== '' && <Note tone="err" text={error} />}
      {isSaved && draft === null && <Note text={t('account.saved')} />}
      <Button label={t('account.save')} busy={isSaving} disabled={!name.trim() || name.trim() === plan?.name} onPress={async () => { if (await startProfile({ name: name.trim() })) setDraft(null) }} />
    </Page>
  )
}

export const PhoneView = () => {
  const { t } = useTranslation()
  return <Page title={t('account.phone')}><PhoneForm /></Page>
}

export const UnitsView = () => {
  const { t } = useTranslation()
  const { plan } = usePlanStore()
  const { error, startProfile } = useAccountStore()
  const units = plan?.units
  const pick = (change: Partial<UnitsInterface>) => { startProfile({ units: change }) }
  return (
    <Page title={t('account.units')} text={t('units.note')}>
      {error !== '' && <Note tone="err" text={error} />}
      <Choice label={t('units.weight')} value={units?.weight ?? null} options={(['kg', 'lb'] as const).map((value) => ({ value, label: t(`units.${value}`) }))} onChange={(weight) => pick({ weight })} />
      <Choice label={t('units.distance')} value={units?.distance ?? null} options={(['km', 'mi'] as const).map((value) => ({ value, label: t(`units.${value}`) }))} onChange={(distance) => pick({ distance })} />
      <Choice label={t('units.week')} value={units?.weekStart ?? null} options={(['monday', 'sunday'] as const).map((value) => ({ value, label: t(`units.${value}`) }))} onChange={(weekStart) => pick({ weekStart })} />
    </Page>
  )
}

export const ModeView = () => {
  const { t } = useTranslation()
  const { mode, startMode } = useTrainingStore()
  return (
    <Page title={t('account.training')}>
      <Choice label={t('mode.label')} value={mode} options={(['sets', 'guided'] as const).map((value) => ({ value, label: t(`train.modes.${value}`), text: t(`mode.${value}Text`) }))} onChange={startMode} />
      <Text kind="small" tone="mute">{t('mode.note')}</Text>
    </Page>
  )
}
