import { useRouter } from 'next/navigation'
import { browserDb } from '@/packages/supabase/client'
import { supaCreateDiscipline, supaRenameDiscipline, supaUseDiscipline } from '@/packages/supabase/services/apiCatalog'
import type { DisciplineInterface } from '@/packages/types/WorkoutInterface'
import { unwrap } from '@/packages/utils/result'
import { useAppStore } from './useAppStore'

// Tipos de rutina del coach. La lista llega del servidor y se vuelve a leer después de cada cambio.
export const useDisciplinesStore = () => {
  const router = useRouter()
  const { attempt, isBusy } = useAppStore()
  const startUse = (type: DisciplineInterface) => attempt(type.code, async () => { unwrap(await supaUseDiscipline(browserDb(), type.code, !type.inUse)); router.refresh() })
  const startRename = (code: string, name: string) => attempt('discipline', async () => { unwrap(await supaRenameDiscipline(browserDb(), code, name)); router.refresh() })
  // Devuelve el código del nuevo, o null si no se pudo.
  const startCreate = async (name: string): Promise<string | null> => {
    let code: string | null = null
    await attempt('discipline', async () => { code = unwrap(await supaCreateDiscipline(browserDb(), name)); router.refresh() })
    return code
  }
  return { isBusy, startUse, startRename, startCreate }
}
