import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Linking } from 'react-native'
import { supaCoachContact } from '@/packages/supabase/services/apiPlan'
import { describeError } from '@/packages/utils/errors'
import { unwrap } from '@/packages/utils/result'

// Cuándo responde. Si no se puede leer, no se muestra.
export const useReplyHours = (tenantId: string) => {
  const [hours, setHours] = useState('')
  useEffect(() => {
    let isOn = true
    supaCoachContact(tenantId).then(({ data }) => { if (isOn) setHours(data?.hours ?? '') })
    return () => { isOn = false }
  }, [tenantId])
  return hours
}

// El número se pide al tocar: no se guarda en el teléfono y siempre es el vigente.
export const useCoachChat = () => {
  const { t } = useTranslation()
  const [isOpening, setIsOpening] = useState(false)
  const [error, setError] = useState('')
  const startChat = async (tenantId: string, coach: string, text: string) => {
    setIsOpening(true)
    setError('')
    try {
      const { phone } = unwrap(await supaCoachContact(tenantId))
      if (!phone) return setError(t('chat.none', { name: coach }))
      await Linking.openURL(`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`)
    } catch (raw) {
      const found = describeError(raw)
      setError('text' in found ? found.text : t(found.key === 'network' ? 'history.needsSignal' : `error.${found.key}`))
    } finally {
      setIsOpening(false)
    }
  }
  return { isOpening, error, startChat }
}
