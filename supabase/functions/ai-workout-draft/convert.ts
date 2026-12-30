import { contentSchema, itemSchema } from '../../../nextjs-app/src/packages/schemas/workoutSchema.ts'
import type { AiDraftInterface, MissingInterface, ReviewField, ReviewInterface } from '../../../nextjs-app/src/packages/types/AiDraftInterface.ts'
import type { BlockInterface, FormatParameters, ItemInterface, LoadInterface, Range } from '../../../nextjs-app/src/packages/types/WorkoutInterface.ts'
import { AMOUNTS, parseAmount } from '../../../nextjs-app/src/packages/utils/prescription.ts'
import { mapRange, newKey, parseRange, toGrams, type WeightUnit } from '../../../nextjs-app/src/packages/utils/workout.ts'
import type { Answer } from './answer.ts'

export type Catalog = {
  exercises: { id: string; name: string; group_code: string }[] // en el mismo orden que se le mandó a la IA
  groups: { code: string }[]
  muscles: { code: string }[]
  weightUnit: WeightUnit
}
type Item = Answer['blocks'][number]['items'][number]

const NAMES = { sets: 'Bloque', amrap: 'AMRAP', emom: 'EMOM', for_time: 'Por tiempo', intervals: 'Intervalos', free: 'Bloque' }
const NO_ID = '00000000-0000-0000-0000-000000000000'
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

// Quita enlaces, etiquetas y caracteres de control. "menos de <60s" se conserva.
export const clean = (text: string): string => text
  .replace(/<\/?[a-z!][^>]*>/gi, ' ')
  .replace(/\b(?:[a-z][a-z0-9+.-]*:\/\/|javascript:|data:|www\.)\S*/gi, ' ')
  .replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:com|mx|net|org|io|be|tv|co|app)(?:\/\S*)?(?![\w.])/gi, ' ')
  .replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '\n' ? c : ' '))
  .replace(/[ \t]+/g, ' ').trim()
const cut = (text: string, max: number) => [...text].slice(0, max).join('').trim()

// "60-90s": la unidad del final vale para los dos números.
const duration = (text: string) => parseAmount('time', text.trim().replace(/^([\d.,]+)\s*(-|a)\s*([\d.,]+)\s*([a-z]+)$/i, '$1$4-$3$4'))

export const convert = (answer: Answer, catalog: Catalog): AiDraftInterface | null => {
  const review: AiDraftInterface['review'] = {}
  const missing: AiDraftInterface['missing'] = {}
  const written: AiDraftInterface['written'] = {}
  const byName = new Map([...catalog.exercises].reverse().map((e) => [plain(e.name), e])) // con dos iguales gana el primero: el suyo
  const byNumber = (id: string) => (/^\d{1,5}$/.test(id.trim()) ? catalog.exercises[Number(id) - 1] : undefined)
  const groups = new Set(catalog.groups.map((g) => g.code))
  const muscles = new Set(catalog.muscles.map((m) => m.code))
  const flag = (key: string, field: ReviewField, text: string) => { (review[key] ??= []).push({ field, text: cut(clean(text), 200) } satisfies ReviewInterface) }

  const find = (raw: Item, key: string) => {
    const name = cut(clean(raw.name), 120)
    // El nombre idéntico manda sobre el id que haya elegido la IA.
    const found = byName.get(plain(name)) ?? byNumber(raw.exercise_id)
    if (found) {
      if (plain(found.name) !== plain(name) && name) written[key] = name
      return found
    }
    const similar = raw.similar_ids.map(byNumber).filter((e) => e !== undefined).map((e) => e.id)
    const roles = new Map<string, 'primary' | 'secondary'>()
    raw.secondary_muscles.forEach((code) => { if (muscles.has(code)) roles.set(code, 'secondary') })
    raw.primary_muscles.forEach((code) => { if (muscles.has(code)) roles.set(code, 'primary') })
    missing[key] = {
      name, similar: [...new Set(similar)].slice(0, 3), group: groups.has(raw.group) ? raw.group : '',
      muscles: [...roles].map(([code, role]) => ({ code, role })),
    } satisfies MissingInterface
  }

  const toItem = (raw: Item, rounds: string, isLast: boolean): ItemInterface => {
    const key = newKey()
    const exercise = find(raw, key)
    const item: ItemInterface = { key, type: exercise?.group_code === 'cardio' ? 'cardio' : 'exercise', ...(exercise ? { exercise_id: exercise.id } : {}) }
    // Entra solo si el editor lo aceptaría; si no, queda señalado con lo que decía.
    const put = (field: ReviewField, text: string, part: Partial<ItemInterface> | null) => {
      if (!text.trim()) return
      if (part && itemSchema.safeParse({ key, type: 'cardio', ...part }).success) Object.assign(item, part)
      else flag(key, field, text)
    }
    const range = (text: string, field: 'sets' | 'rir' | 'rpe') => { const value = parseRange(text); return value === null ? null : { [field]: value } }
    const sets = raw.sets.trim() || rounds
    put('sets', sets, range(sets, 'sets'))
    const amount = raw.amount_kind === 'time' ? duration(raw.amount) : parseAmount(raw.amount_kind, raw.amount)
    put('amount', raw.amount, amount === null ? null : { [AMOUNTS[raw.amount_kind].field]: amount })
    put('load', raw.load, toLoad(raw))
    put('rir', raw.rir, range(raw.rir, 'rir'))
    put('rpe', raw.rpe, range(raw.rpe, 'rpe'))
    const beats = raw.tempo.toUpperCase().match(/^\s*(\d{1,2}|X)[-\s/:]*(\d{1,2}|X)[-\s/:]*(\d{1,2}|X)[-\s/:]*(\d{1,2}|X)\s*$/)
    const tempo = /^[\dX]{4}$/i.test(raw.tempo.trim()) ? [...raw.tempo.trim().toUpperCase()] : beats?.slice(1)
    put('tempo', raw.tempo, tempo ? { tempo: tempo.map((v) => (v === 'X' ? 'X' : Number(v))) } : null)
    const rest = duration(raw.rest)
    put('rest', raw.rest, typeof rest === 'number' ? { rest_ms: rest } : null)
    if (raw.unilateral) item.unilateral = true
    if (raw.superset_next && !isLast) item.superset_next = true
    const notes = clean(raw.notes)
    if (notes) item.notes = cut(notes, 500)
    if ([...notes].length > 500) flag(key, 'long', '')
    // La pantalla ya dice cuáles no se encontraron: de esos avisos solo queda lo demás.
    const doubt = exercise ? raw.review : raw.review.split(/[;.]\s*/).filter((part) => !/encontr|en la lista|similar|coincid/i.test(part)).join('. ')
    if (doubt.trim()) flag(key, 'note', doubt)
    return item
  }
  const toLoad = (raw: Item): Partial<ItemInterface> | null => {
    const value = parseRange(raw.load.replace(/\s*(kg|kilos?|lbs?|libras?|%)\s*$/i, ''))
    if (value === null || raw.load_unit === 'none') return null
    const mode = raw.load_mode === 'total' ? {} : { mode: raw.load_mode }
    const unit = raw.load_unit === 'weight' ? catalog.weightUnit : raw.load_unit
    const load: LoadInterface = unit === 'kg' || unit === 'lb' ? { unit: 'kg', value: mapRange(value, (n) => toGrams(n, unit)), ...mode } : { unit, value, ...mode }
    return { load }
  }

  const blocks = answer.blocks.filter((b) => b.items.length).slice(0, 20).map((raw, index): BlockInterface => {
    const key = newKey()
    const parameters: FormatParameters = {}
    const count = (text: string) => { const n = parseRange(text); return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 100 ? n : null }
    const time = (text: string) => { const n = duration(text); return typeof n === 'number' ? n : null }
    // Cada formato acepta solo sus valores; lo que no cabe queda señalado.
    const FIELDS: Record<BlockInterface['base_type'], Partial<Record<ReviewField, keyof FormatParameters>>> = {
      sets: {}, amrap: { time_cap: 'time_cap_ms' }, emom: { interval: 'interval_ms', rounds: 'rounds' }, for_time: { rounds: 'rounds', time_cap: 'time_cap_ms' },
      intervals: { rounds: 'rounds', work: 'work_ms', rest: 'rest_ms' }, free: {},
    }
    const asSets = raw.base_type === 'sets' && count(raw.rounds) !== null && raw.items.every((i) => !i.sets.trim())
    for (const field of ['rounds', 'time_cap', 'interval', 'work', 'rest'] as const) {
      const text = raw[field].trim()
      if (!text || (field === 'rounds' && asSets)) continue
      const target = FIELDS[raw.base_type][field]
      const value: Range | null = field === 'rounds' ? count(text) : time(text)
      if (target && value !== null) parameters[target] = value
      else flag(key, field, text)
    }
    const items = raw.items.slice(0, 40)
    if (raw.items.length > items.length) flag(key, 'cut', '')
    if (raw.review.trim()) flag(key, 'note', raw.review)
    const notes = clean(raw.notes)
    if ([...notes].length > 500) flag(key, 'long', '')
    return {
      key, name: cut(clean(raw.name), 60) || (NAMES[raw.base_type] === 'Bloque' ? `Bloque ${index + 1}` : NAMES[raw.base_type]), base_type: raw.base_type,
      ...(Object.keys(parameters).length ? { parameters } : {}), ...(notes ? { notes: cut(notes, 500) } : {}),
      items: items.map((item, i) => toItem(item, asSets ? raw.rounds : '', i === items.length - 1)),
    }
  })
  if (!blocks.length) return null
  if (answer.blocks.filter((b) => b.items.length).length > 20) flag(blocks.at(-1)!.key, 'cut', '')

  const content = { schema: 1 as const, blocks }
  // El mismo Zod del editor. A los no encontrados se les pone un id de relleno solo para revisar lo demás.
  contentSchema.parse({ ...content, blocks: blocks.map((b) => ({ ...b, items: b.items.map((i) => (missing[i.key] ? { ...i, exercise_id: NO_ID } : i)) })) })
  return { content, written, missing, review }
}
