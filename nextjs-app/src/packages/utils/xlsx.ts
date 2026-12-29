// Leer y escribir Excel (.xlsx) y CSV sin librerías: un .xlsx es un ZIP con XML adentro.
export type Cell = string | number | null | undefined
export interface SheetInterface { name: string; rows: Cell[][]; widths?: number[] }

const MAX_FILE = 2_000_000
const MAX_TEXT = 20_000_000 // Lo que puede medir una hoja al abrirse: evita archivos hechos para llenar la memoria.
const utf8 = new TextEncoder()

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (data: Uint8Array) => {
  let c = 0xffffffff
  for (const byte of data) c = CRC[(c ^ byte) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const zip = (files: { name: string; text: string }[]): Blob => {
  const parts: Uint8Array<ArrayBuffer>[] = []
  const index: Uint8Array<ArrayBuffer>[] = []
  let at = 0
  for (const file of files) {
    const [name, data] = [utf8.encode(file.name), utf8.encode(file.text)]
    // Lo común entre la cabecera del archivo y la del índice: versión, UTF-8, sin comprimir, fecha fija.
    const common = new DataView(new ArrayBuffer(26))
    common.setUint16(0, 20, true); common.setUint16(2, 0x0800, true); common.setUint16(8, 33, true)
    common.setUint32(10, crc32(data), true); common.setUint32(14, data.length, true); common.setUint32(18, data.length, true); common.setUint16(22, name.length, true)
    const local = new Uint8Array(30 + name.length)
    local.set([0x50, 0x4b, 3, 4]); local.set(new Uint8Array(common.buffer), 4); local.set(name, 30)
    const entry = new Uint8Array(46 + name.length)
    entry.set([0x50, 0x4b, 1, 2, 20, 0]); entry.set(new Uint8Array(common.buffer), 6)
    new DataView(entry.buffer).setUint32(42, at, true); entry.set(name, 46)
    parts.push(local, data); index.push(entry)
    at += local.length + data.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true)
  end.setUint32(12, index.reduce((sum, x) => sum + x.length, 0), true); end.setUint32(16, at, true)
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const escape = (text: string) =>
  text.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const column = (n: number): string => (n < 26 ? '' : column(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26))
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'

// La primera fila son los títulos. Todo va como texto o número, nunca como fórmula.
const sheetXml = ({ rows, widths = [] }: SheetInterface) => {
  const count = Math.max(1, ...rows.map((row) => row.length))
  const cols = Array.from({ length: count }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${widths[i] ?? 22}" style="1" customWidth="1"/>`).join('')
  const body = rows.map((row, r) => `<row r="${r + 1}">${row.map((cell, c) => {
    if (cell === null || cell === undefined || cell === '') return ''
    const at = `r="${column(c)}${r + 1}" s="${r ? 1 : 2}"`
    return typeof cell === 'number' ? `<c ${at}><v>${cell}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${escape(cell.slice(0, 32_000))}</t></is></c>`
  }).join('')}</row>`).join('')
  return `${HEAD}<worksheet ${MAIN}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`
}

export const writeXlsx = (sheets: SheetInterface[]): Blob => zip([
  { name: '[Content_Types].xml', text: `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
  { name: '_rels/.rels', text: `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
  { name: 'xl/workbook.xml', text: `${HEAD}<workbook ${MAIN} xmlns:r="${REL}"><sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
  { name: 'xl/_rels/workbook.xml.rels', text: `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
  // Estilo 1: texto (formato 49), para que Excel no convierta "8-10" en una fecha. Estilo 2: títulos en negrita.
  { name: 'xl/styles.xml', text: `${HEAD}<styleSheet ${MAIN}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" applyFont="1" applyNumberFormat="1"/></cellXfs></styleSheet>` },
  ...sheets.map((sheet, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(sheet) })),
])

export const downloadFile = (blob: Blob, name: string) => {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

const inflate = async (data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> => {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for (let step = await reader.read(); !step.done; step = await reader.read()) {
    size += step.value.length
    if (size > MAX_TEXT) { await reader.cancel(); throw new Error('size') }
    parts.push(step.value as Uint8Array<ArrayBuffer>)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

const openZip = (bytes: Uint8Array<ArrayBuffer>) => {
  const view = new DataView(bytes.buffer)
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('format')
  const found = new Map<string, { method: number; size: number; at: number }>()
  let at = view.getUint32(end + 16, true)
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const long = view.getUint16(at + 28, true)
    found.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long)), { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), at: view.getUint32(at + 42, true) })
    at += 46 + long + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return async (name: string): Promise<Document | null> => {
    const file = found.get(name)
    if (!file) return null
    const from = file.at + 30 + view.getUint16(file.at + 26, true) + view.getUint16(file.at + 28, true)
    const raw = bytes.slice(from, from + file.size)
    return new DOMParser().parseFromString(new TextDecoder().decode(file.method ? await inflate(raw) : raw), 'application/xml')
  }
}

const tags = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS('*', name)]
// Los textos con partes de distinto formato vienen en varios <t>; <rPh> es solo pronunciación.
const textOf = (node: Element) => tags(node, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('')

const readXlsx = async (bytes: Uint8Array<ArrayBuffer>, wanted: string): Promise<string[][]> => {
  const open = openZip(bytes)
  const [book, links, shared] = await Promise.all([open('xl/workbook.xml'), open('xl/_rels/workbook.xml.rels'), open('xl/sharedStrings.xml')])
  if (!book || !links) throw new Error('format')
  const sheets = tags(book, 'sheet')
  const sheet = sheets.find((s) => s.getAttribute('name') === wanted) ?? sheets[0]
  const target = tags(links, 'Relationship').find((l) => l.getAttribute('Id') === sheet?.getAttributeNS(REL, 'id'))?.getAttribute('Target')
  const page = target && await open(target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  if (!page) throw new Error('format')
  const strings = shared ? tags(shared, 'si').map(textOf) : []
  const rows: string[][] = []
  for (const row of tags(page, 'row')) {
    const cells: string[] = []
    for (const cell of tags(row, 'c')) {
      const letters = cell.getAttribute('r')?.match(/^[A-Z]{1,3}/)?.[0]
      const at = letters ? [...letters].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : cells.length
      if (at > 50) continue
      const value = tags(cell, 'v')[0]?.textContent ?? ''
      const type = cell.getAttribute('t')
      cells[at] = (type === 's' ? strings[Number(value)] ?? '' : type === 'inlineStr' ? textOf(cell) : value).trim()
    }
    rows[Number(row.getAttribute('r') ?? rows.length + 1) - 1] = Array.from(cells, (c) => c ?? '')
    if (rows.length > 20_000) throw new Error('size')
  }
  return Array.from(rows, (row) => row ?? [])
}

export const readCsv = (text: string): string[][] => {
  const first = text.slice(0, text.search(/[\r\n]|$/))
  const mark = [';', '\t', ','].reduce((best, x) => (first.split(x).length > first.split(best).length ? x : best), ',')
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  const close = () => { rows[rows.length - 1].push(cell.trim()); cell = '' }
  for (let i = 0; i < text.length; i++) {
    const x = text[i]
    if (quoted) {
      if (x !== '"') cell += x
      else if (text[i + 1] === '"') { cell += '"'; i++ } else quoted = false
    } else if (x === '"' && !cell.trim()) { cell = ''; quoted = true } else if (x === mark) close()
    else if (x === '\n') { close(); rows.push([]) } else if (x !== '\r') cell += x
  }
  close()
  return rows
}

// Lee la hoja `wanted` (o la primera). Lanza 'size' o 'format'.
export const readTable = async (file: File, wanted: string): Promise<string[][]> => {
  if (file.size > MAX_FILE) throw new Error('size')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try { return await readXlsx(bytes, wanted) } catch (error) { throw new Error((error as Error).message === 'size' ? 'size' : 'format') }
  }
  // .xls viejo, PDF, imágenes: no son texto.
  if (bytes.subarray(0, 2000).includes(0)) throw new Error('format')
  // Excel en español suele guardar el CSV en Windows-1252.
  try { return readCsv(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) } catch { return readCsv(new TextDecoder('windows-1252').decode(bytes)) }
}
