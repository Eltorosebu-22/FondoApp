import { useTranslations } from 'next-intl'
import type { ReviewInterface } from '@/packages/types/AiDraftInterface'

// Lo que la IA no entendió o no cupo. Se quita al revisarlo.
export const ReviewList = ({ list }: { list: ReviewInterface[] | undefined }) => {
  const t = useTranslations('builder.ai.review')
  if (!list?.length) return null
  return <span className="block text-[14px] leading-5 font-semibold text-warn-ink">{list.map(({ field, text }, i) => <span key={i} className="block break-words">{t(field, { text })}</span>)}</span>
}
