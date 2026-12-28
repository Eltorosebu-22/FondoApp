import type { Metadata } from 'next'
import { texts } from '@/packages/i18n/server'
import { WelcomeForm } from './WelcomeForm'

export const metadata: Metadata = { title: texts('auth')('welcome.title') }
const Page = () => <WelcomeForm />
export default Page
