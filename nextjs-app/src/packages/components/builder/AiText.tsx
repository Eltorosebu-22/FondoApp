import { useTranslations } from 'next-intl'
import Link from 'next/link'
import type { useAiDraftStore } from '@/packages/hooks/useStore/useAiDraftStore'
import { Button } from '@/packages/ui/Button'
import { TextArea } from '@/packages/ui/Field'
import { Note } from '@/packages/ui/Note'

const EXAMPLES = ['strength', 'hybrid', 'upper'] as const

// El texto del coach, con ejemplos y avisos. Sirve en la página y dentro del editor.
export const AiText = ({ store }: { store: ReturnType<typeof useAiDraftStore> }) => {
  const t = useTranslations('builder.ai')
  const { text, setText, usage, length, isTooLong, isDrafting, problem } = store
  // Un ejemplo nunca reemplaza lo que el coach ya escribió.
  const canTry = !isDrafting && (!length || EXAMPLES.some((key) => t(`examples.${key}Text`) === text))
  return (
    <>
      <TextArea label={t('label')} rows={10} value={text} disabled={isDrafting} placeholder={t('placeholder')} onChange={(e) => setText(e.target.value)}
        hint={usage ? t('count', { count: length, max: usage.max_input_chars }) : undefined} error={isTooLong && usage ? t('tooLong', { max: usage.max_input_chars }) : ''} />
      {canTry && <div role="group" aria-label={t('try')} className="flex flex-wrap items-center gap-2"><span className="text-mute">{t('try')}</span>{EXAMPLES.map((key) => <Button key={key} small tone="quiet" onClick={() => setText(t(`examples.${key}Text`))}>{t(`examples.${key}`)}</Button>)}</div>}
      <div aria-live="polite" className="empty:hidden">
        {isDrafting ? <p className="text-mute">{t('wait')}</p> : problem ? <Note tone="err">{problem} {t('kept')}</Note> : null}
      </div>
      <p className="text-[14px] leading-5 text-mute">{t.rich('privacy', { link: (chunks) => <Link href="/privacidad" target="_blank" className="font-semibold text-link underline underline-offset-4">{chunks}</Link> })}</p>
    </>
  )
}
