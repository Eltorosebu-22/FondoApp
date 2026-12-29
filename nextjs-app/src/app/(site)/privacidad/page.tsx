import type { Metadata } from 'next'
import content from '@/packages/i18n/es/legal/privacy.json'
import { LegalText } from '../components/LegalText'

export const metadata: Metadata = { title: content.title, robots: { index: false } }
const Page = () => <LegalText content={content} />
export default Page
