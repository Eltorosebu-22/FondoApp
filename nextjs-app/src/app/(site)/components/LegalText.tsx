import { TERMS_VERSION } from '@/packages/constants/legal'
import { texts } from '@/packages/i18n/server'
import { SiteHeader } from './SiteHeader'

type Section = { title: string; text: string[]; list?: string[]; table?: { head: string[]; rows: string[][] }; after?: string[] }
type Legal = { title: string; intro: string; sections: Section[] }

// Resalta lo que falta completar, para que nadie abra al público sin verlo.
const Line = ({ text }: { text: string }) => text.split(/(\[Falta: [^\]]+\])/).map((part, i) =>
  part.startsWith('[Falta') ? <mark key={i} className="rounded bg-now px-1 font-semibold text-night">{part}</mark> : part)
const Lines = ({ items }: { items?: string[] }) => items?.map((text) => <p key={text}><Line text={text} /></p>)

const Table = ({ title, table }: { title: string; table: NonNullable<Section['table']> }) => (
  <table className="w-full table-fixed border-collapse text-left">
    <caption className="sr-only">{title}</caption>
    <thead><tr className="border-b border-edge">{table.head.map((name, i) => <th key={name} scope="col" className={`py-2 pr-4 align-bottom ${i ? '' : 'w-[36%]'}`}>{name}</th>)}</tr></thead>
    <tbody>
      {table.rows.map(([name, ...cells]) => (
        <tr key={name} className="border-b border-surface">
          <th scope="row" className="py-3 pr-4 align-top font-semibold break-words">{name}</th>
          {cells.map((text) => <td key={text} className="py-3 align-top break-words"><Line text={text} /></td>)}
        </tr>
      ))}
    </tbody>
  </table>
)

export const LegalText = ({ content }: { content: Legal }) => {
  const t = texts('landing')
  const sections = content.sections.map((section, i) => ({ ...section, id: `s${i + 1}`, title: `${i + 1}. ${section.title}` }))
  return (
    <>
      <div className="on-night bg-night text-white"><SiteHeader /></div>
      <main id="contenido" className="mx-auto flex w-full max-w-[760px] flex-col gap-10 px-5 py-12 lg:py-16">
        <div className="flex flex-col gap-3">
          <h1 className="text-[34px] leading-9 lg:text-[40px] lg:leading-[42px]">{content.title}</h1>
          <p className="text-mute">{t('legal.version', { version: TERMS_VERSION })}</p>
          <p className="rounded-field bg-warn p-4 text-warn-ink"><strong>{t('legal.draft')}.</strong> {t('legal.draftText')}</p>
          <p><Line text={content.intro} /></p>
        </div>
        <nav aria-labelledby="indice" className="flex flex-col gap-3">
          <h2 id="indice">{t('legal.index')}</h2>
          <ul className="sm:columns-2 sm:gap-8">
            {sections.map(({ id, title }) => <li key={id} className="break-inside-avoid"><a href={`#${id}`} className="block py-2 text-link underline underline-offset-4">{title}</a></li>)}
          </ul>
        </nav>
        {sections.map(({ id, title, text, list, table, after }) => (
          <section key={id} id={id} aria-labelledby={`${id}-t`} className="flex scroll-mt-6 flex-col gap-3">
            <h2 id={`${id}-t`}>{title}</h2>
            <Lines items={text} />
            {list && <ul className="flex list-disc flex-col gap-2 pl-5">{list.map((item) => <li key={item}><Line text={item} /></li>)}</ul>}
            {table && <Table title={title} table={table} />}
            <Lines items={after} />
          </section>
        ))}
      </main>
    </>
  )
}
