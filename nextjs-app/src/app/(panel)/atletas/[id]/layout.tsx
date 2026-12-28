import { Suspense } from 'react'
import { Skeleton } from '@/packages/ui/Layout'
import { AthleteHeaderData } from './components/AthleteHeaderData'

const AthleteLayout = ({ children, params }: LayoutProps<'/atletas/[id]'>) => (
  <>
    <Suspense fallback={<Skeleton className="h-36" />}><AthleteHeaderData params={params} /></Suspense>
    {children}
  </>
)
export default AthleteLayout
