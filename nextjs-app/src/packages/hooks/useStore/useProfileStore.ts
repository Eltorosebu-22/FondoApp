import { useTranslations } from 'next-intl'
import { browserDb } from '@/packages/supabase/client'
import {
  supaCertificateLink, supaDeleteCertification, supaRemovePhoto, supaRequestListing, supaSaveCertification, supaSaveProfile, supaUploadPhoto,
} from '@/packages/supabase/services/apiProfile'
import { profileSlice } from '@/packages/store/slices/profile.slice'
import type { CertificationInterface, ProfileFormInterface, ProfilePageInterface } from '@/packages/types/ProfileInterface'
import { unwrap } from '@/packages/utils/result'
import { useSection } from './useSection'

export const useProfileStore = (initial: ProfilePageInterface) => {
  const t = useTranslations('profile')
  const { data: profile, save, isBusy, notify } = useSection(profileSlice, (s) => s.profile.data, initial)
  const { tenantId, links } = profile
  const startSave = (form: ProfileFormInterface) => save('profile', async () => { unwrap(await supaSaveProfile(browserDb(), form, links)) }, t('saved'))
  const startRequest = () => save('request', async () => { unwrap(await supaRequestListing(browserDb())) }, t('sent'))
  const startPhoto = (file: File | null) => save('photo', async () => { unwrap(file ? await supaUploadPhoto(browserDb(), tenantId, file) : await supaRemovePhoto(browserDb(), tenantId)) }, t(file ? 'photo.saved' : 'photo.removed'))
  const startSaveCertification = (c: CertificationInterface, file: File | null) => save('certification', async () => { unwrap(await supaSaveCertification(browserDb(), tenantId, c, file)) }, t('certs.saved'))
  const startDeleteCertification = (c: CertificationInterface) => save('certification', async () => { unwrap(await supaDeleteCertification(browserDb(), tenantId, c)) }, t('certs.removed'))
  // Se abre la pestaña antes de pedir el enlace: después, el navegador la bloquearía.
  const startOpenFile = (id: string) => {
    const tab = window.open('', '_blank')
    return save('file', async () => {
      const link = await supaCertificateLink(browserDb(), tenantId, id)
      if (link.error) { tab?.close(); throw link.error }
      if (tab) { tab.opener = null; tab.location.href = link.data }
    })
  }
  return { profile, isBusy, notify, startSave, startRequest, startPhoto, startSaveCertification, startDeleteCertification, startOpenFile }
}
