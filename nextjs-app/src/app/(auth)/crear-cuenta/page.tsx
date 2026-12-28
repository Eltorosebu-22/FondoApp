import type { Metadata } from 'next'
import { texts } from '@/packages/i18n/server'
import { SignupForm } from './SignupForm'

export const metadata: Metadata = { title: texts('auth')('signup.title') }
const Page = () => <SignupForm />
export default Page
