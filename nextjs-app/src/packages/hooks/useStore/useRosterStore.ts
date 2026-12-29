import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { browserDb } from '@/packages/supabase/client'
import {
  supaChooseAthletes, supaCreateInviteCode, supaDecideRequest, supaRevokeInviteCode,
} from '@/packages/supabase/services/apiRoster'
import { addCode, deleteCode, deleteRequest, loadRoster } from '@/packages/store/slices/roster.slice'
import type { RequestInterface, RosterInterface } from '@/packages/types/RosterInterface'
import { unwrap } from '@/packages/utils/result'
import { useAppDispatch, useAppSelector, useAppStore } from './useAppStore'
import { useHydrate } from './useHydrate'

export const useRosterStore = (initial: RosterInterface) => {
  const dispatch = useAppDispatch()
  const router = useRouter()
  const { attempt, notify, isBusy } = useAppStore()
  const t = useTranslations('roster')
  const roster = useHydrate(initial, loadRoster)(useAppSelector((s) => s.roster.data))

  const startCreateCode = (label: string) => attempt('code', async () => {
    const code = unwrap(await supaCreateInviteCode(browserDb(), label.trim()))
    dispatch(addCode({ id: code.id, code: code.code, label: code.label, expiresAt: code.expires_at }))
    router.refresh() // Sin esto, al salir y volver se vería la lista de antes.
  })
  const startRevokeCode = (id: string) => attempt(id, async () => {
    unwrap(await supaRevokeInviteCode(browserDb(), id))
    dispatch(deleteCode(id))
    notify(t('codes.revoked'))
    router.refresh()
  })
  const startDecideRequest = (request: RequestInterface, accept: boolean) => attempt(request.id, async () => {
    unwrap(await supaDecideRequest(browserDb(), request.id, accept))
    dispatch(deleteRequest(request.id))
    notify(accept ? t('request.accepted', { name: request.name }) : t('request.declined'))
    router.refresh()
  })
  const startChooseAthletes = (ids: string[]) => attempt('choose', async () => {
    unwrap(await supaChooseAthletes(browserDb(), ids))
    notify(t('over.saved'))
    router.refresh()
  })
  return { roster, isBusy, notify, startCreateCode, startRevokeCode, startDecideRequest, startChooseAthletes }
}
