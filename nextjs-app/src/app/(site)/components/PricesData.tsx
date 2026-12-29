import { cacheLife } from 'next/cache'
import { supaGetPublicPrices } from '@/packages/supabase/services/apiPrices'
import { PricesClient } from './PricesClient'

// Un cambio de precio en la base se ve aquí en una hora como máximo. Si falla, se reintenta al minuto.
const loadPrices = async () => {
  'use cache'
  const { data } = await supaGetPublicPrices()
  if (data?.length) cacheLife('hours')
  else cacheLife('minutes')
  return data ?? []
}
export const PricesData = async () => <PricesClient plans={await loadPrices()} />
