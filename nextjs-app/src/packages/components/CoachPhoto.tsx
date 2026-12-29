import { photoUrl } from '@/packages/supabase/services/apiProfile'
import { Avatar } from '@/packages/ui/Layout'

export const CoachPhoto = ({ tenantId, at, name, size }: { tenantId: string; at: string | null; name: string; size: number }) => at
  // eslint-disable-next-line @next/next/no-img-element -- ya pesa menos de 2 MB y cambia con ?v=
  ? <img src={photoUrl(tenantId, at)} alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 rounded-full object-cover" />
  : <Avatar name={name} size={size} />
// La misma foto llenando su recuadro.
// eslint-disable-next-line @next/next/no-img-element -- ya pesa menos de 2 MB y cambia con ?v=
export const CoverPhoto = ({ tenantId, at }: { tenantId: string; at: string }) => <img src={photoUrl(tenantId, at)} alt="" className="absolute inset-0 size-full object-cover" />
