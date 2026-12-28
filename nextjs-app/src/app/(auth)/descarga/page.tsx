import type { Metadata } from 'next'
import { texts } from '@/packages/i18n/server'
import { DownloadView } from './DownloadView'

export const metadata: Metadata = { title: texts('auth')('download.title') }
const Page = () => <DownloadView />
export default Page
