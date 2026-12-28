import type { Metadata } from 'next'
import { texts } from '@/packages/i18n/server'
import { ForgotForm } from './ForgotForm'

export const metadata: Metadata = { title: texts('auth')('forgot.title') }
const Page = () => <ForgotForm />
export default Page
