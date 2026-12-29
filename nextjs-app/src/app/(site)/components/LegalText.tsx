import { TERMS_VERSION } from '@/packages/constants/legal'
import { texts } from '@/packages/i18n/server'
import { SiteHeader } from './SiteHeader'

type Legal = { title: string; intro: string; sections: { title: string; text: string[]; list?: string[] }[] }

// Resalta lo que falta completar, para que nadie abra al público sin verlo.
const Line = ({ text }: { text: string }) => text.split(/(\[Falta: [^\]]+\])/).map((part, i) =>
  part.startsWith('[Falta') ? <mark key={i} className="rounded bg-now px-1 font-semibold text-night">{part}</mark> : part)

export const LegalText = ({ content }: { content: Legal }) => {
  const t = texts('landing')
  return (
    <>
      <div className="on-night bg-night text-white"><SiteHeader /></div>
      <main id="contenido" className="mx-auto flex w-full max-w-[760px] flex-col gap-8 px-5 py-12 lg:py-16">
        <div className="flex flex-col gap-3">
          <h1 className="text-[34px] leading-9 lg:text-[40px] lg:leading-[42px]">{content.title}</h1>
          <p className="text-mute">{t('legal.version', { version: TERMS_VERSION })}</p>
          <p className="rounded-field bg-warn p-4 text-warn-ink"><strong>{t('legal.draft')}.</strong> {t('legal.draftText')}</p>
          <p><Line text={content.intro} /></p>
        </div>
        {content.sections.map((section) => (
          <section key={section.title} className="flex flex-col gap-3">
            <h2>{section.title}</h2>
            {section.text.map((text) => <p key={text}><Line text={text} /></p>)}
            {section.list && <ul className="flex list-disc flex-col gap-2 pl-5">{section.list.map((text) => <li key={text}><Line text={text} /></li>)}</ul>}
          </section>
        ))}
      </main>
    </>
  )
}
