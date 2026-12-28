import type { Metadata } from 'next'
import { texts } from '@/packages/i18n/server'
import { ResetForm } from './ResetForm'

export const metadata: Metadata = { title: texts('auth')('reset.title') }
const Page = () => <ResetForm />
export default Page
