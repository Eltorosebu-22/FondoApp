// ¿El esquema Zod y la base aceptan y rechazan lo mismo? Solo lee; no guarda nada.
// Uso, desde nextjs-app: node tests/workout-schema.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { contentSchema } from '../src/packages/schemas/workoutSchema.ts'

const ID = '00000000-0000-4000-8000-000000000001'
const item = (extra = {}) => ({ key: 'i1', type: 'exercise', exercise_id: ID, ...extra })
const block = (extra = {}) => ({ key: 'b1', name: 'Fuerza', base_type: 'sets', items: [], ...extra })
const one = (extra) => ({ schema: 1, blocks: [block({ items: [item(extra)] })] })
const inBlock = (extra) => ({ schema: 1, blocks: [block(extra)] })
const cases = []
const add = (name, content) => cases.push([name, content])

// Cada campo numérico justo dentro y justo fuera de sus límites, y con valores de otro tipo.
const RANGES = { sets: [1, 100], reps: [1, 1000], rir: [0, 10], rpe: [1, 10], rounds: [1, 100], duration_ms: [1000, 86400000], distance_m: [1, 500000], calories: [1, 10000], pace_ms_per_km: [60000, 3600000], hr_zone: [1, 5], power_w: [1, 3000], cadence_rpm: [1, 300], incline_pct: [0, 50] }
const NUMBERS = { work_ms: [1000, 86400000], rest_ms: [0, 3600000], rest_after_ms: [0, 3600000], height_cm: [1, 300] }
for (const [field, [lo, hi]] of Object.entries({ ...RANGES, ...NUMBERS })) {
  for (const value of [lo, hi, lo - 1, hi + 1, lo + 0.5, lo + 0.25, String(lo), null, true, [], {}, { min: lo, max: hi }, { min: hi, max: lo }, { min: lo }, { min: lo, max: hi, x: 1 }, { min: lo, max: hi + 1 }]) add(`${field} ${JSON.stringify(value)}`, one({ [field]: value }))
}
for (const pace_effort of ['easy', 'medium', 'hard', 'suave', '', 1, null]) add(`esfuerzo ${pace_effort}`, one({ pace_effort }))
for (const pace_unit of ['500m', 'mi', 'km', '', null]) { add(`unidad ${pace_unit}`, one({ pace_unit, pace_ms_per_km: 250000 })); add(`unidad ${pace_unit} sin ritmo`, one({ pace_unit })) }
add('esfuerzo y ritmo exacto', one({ pace_effort: 'easy', pace_ms_per_km: 300000 }))
for (const reps of ['10-8-6', '10', '10-8-', '', '1000-1', Array(20).fill('5').join('-'), Array(21).fill('5').join('-')]) add(`reps "${reps}"`, one({ reps }))
const LOADS = { kg: [0, 1000000], pct_1rm: [1, 150], pct_bw: [1, 500], band: [1, 5], machine: [1, 100], rpe: [1, 10], none: [1, 1], otra: [1, 1] }
for (const [unit, [lo, hi]] of Object.entries(LOADS)) {
  for (const value of [undefined, null, lo, hi, lo - 1, hi + 1, lo + 0.5, { min: lo, max: hi }]) add(`carga ${unit} ${JSON.stringify(value)}`, one({ load: { unit, value } }))
}
for (const load of [{}, null, 'kg', { value: 5 }, { unit: 'none', mode: 'total' }, { unit: 'kg', value: 5, mode: 'per_hand' }, { unit: 'kg', value: 5, mode: 'x' }, { unit: 'kg', value: 5, mode: null }, { unit: 'kg', value: 5, extra: 1 }]) add(`carga ${JSON.stringify(load)}`, one({ load }))
const TECHNIQUES = [{ type: 'straight' }, { type: 'straight', reps: 1 }, { type: 'cluster', groups: 2, reps: 1, pause_ms: 1000 }, { type: 'cluster', groups: 1, reps: 1, pause_ms: 1000 }, { type: 'cluster', groups: 2, reps: 1 }, { type: 'drop_set', drops: 10, drop_pct: 90 }, { type: 'drop_set', drops: 11, drop_pct: 90 }, { type: 'drop_set', drops: 1, drop_pct: 91 }, { type: 'rest_pause', pauses: 1, pause_ms: 300000 }, { type: 'rest_pause', pauses: 1, pause_ms: 300001 }, { type: 'myo_reps', mini_sets: 20, reps: 50, pause_ms: 1000 }, { type: 'myo_reps', mini_sets: 21, reps: 50, pause_ms: 1000 }, { type: 'x' }, {}, null, 'straight']
for (const technique of TECHNIQUES) add(`técnica ${JSON.stringify(technique)}`, one({ technique }))
for (const tempo of [[3, 0, 'X', 0], [3, 0, 'x', 0], [3, 0, 1], [3, 0, 1, 0, 0], [61, 0, 0, 0], [0.5, 0, 0, 0], '30X0', null]) add(`tempo ${JSON.stringify(tempo)}`, one({ tempo }))
const LISTS = [[{ kind: 'warmup' }], [], [{}], [{ kind: 'x' }], [{ kind: 'top', reps: 5, rir: 1, load: { unit: 'kg', value: 5 } }], [{ kind: 'top', reps: '5-3' }], [{ kind: 'top', otro: 1 }], [{ kind: 'top', load: {} }], Array(30).fill({ kind: 'normal' }), Array(31).fill({ kind: 'normal' }), {}, null, [null]]
for (const set_list of LISTS) add(`series ${JSON.stringify(set_list).slice(0, 60)}`, one({ set_list }))
for (const notes of ['a', '', ' ', 'á'.repeat(500), '😀'.repeat(500), 'a'.repeat(501), null, 5]) add(`notas ${JSON.stringify(notes).slice(0, 12)}`, one({ notes }))
for (const video_url of ['https://youtu.be/abc_123', 'https://www.youtube.com/watch?v=abc', 'https://www.youtube.com/watch?v=abc&t=3', 'https://vimeo.com/123', 'http://youtu.be/abc', 'https://example.com/abc', 'https://youtu.be/abc" x', 'javascript:alert(1)', '', null, `https://youtu.be/${'a'.repeat(300)}`]) add(`video ${String(video_url).slice(0, 50)}`, one({ video_url }))
for (const field of ['unilateral', 'superset_next']) for (const value of [true, false, 'true', 1, null]) add(`${field} ${JSON.stringify(value)}`, one({ [field]: value }))
for (const value of [ID, ID.toUpperCase(), 'x', '', null]) { add(`ejercicio ${value}`, one({ exercise_id: value })); add(`alternativa ${value}`, one({ alternative_exercise_id: value })); add(`formato ${value}`, inBlock({ format_id: value })) }
for (const type of ['exercise', 'cardio', 'interval', 'station', 'transition', 'x', null, undefined]) add(`tipo ${type} sin ejercicio`, one({ type, exercise_id: undefined }))
for (const key of ['a', 'A_-9', '', 'a b', 'á', 'a'.repeat(40), 'a'.repeat(41), 5, null, undefined]) { add(`llave ${key}`, one({ key })); add(`llave de bloque ${key}`, inBlock({ key })) }
add('campo desconocido', one({ otro: 1 }))
const PARAMS = { sets: 5, group_size: 2, time_cap_ms: 60000, interval_ms: 60000, rounds: 5, work_ms: 60000, rest_ms: 0 }
for (const base_type of ['sets', 'amrap', 'emom', 'for_time', 'intervals', 'free', 'x', null]) {
  add(`bloque ${base_type}`, inBlock({ base_type })); add(`bloque ${base_type} {}`, inBlock({ base_type, parameters: {} }))
  for (const [name, value] of Object.entries(PARAMS)) for (const v of [value, 0, 1.5, 101, 86400000, 86400001, '5', null]) add(`${base_type} ${name} ${v}`, inBlock({ base_type, parameters: { [name]: v } }))
}
for (const parameters of [null, [], 'x', { otro: 1 }]) add(`parámetros ${JSON.stringify(parameters)}`, inBlock({ parameters }))
for (const name of ['a', '', 'a'.repeat(60), 'a'.repeat(61), '😀'.repeat(60), null, undefined]) add(`nombre ${String(name).slice(0, 8)}`, inBlock({ name }))
for (const notes of ['a', '', 'a'.repeat(501), null]) add(`notas de bloque ${String(notes).slice(0, 8)}`, inBlock({ notes }))
for (const items of [undefined, null, {}, [null], [5]]) add(`ejercicios ${JSON.stringify(items)}`, inBlock({ items }))
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i))
for (const n of [40, 41]) add(`${n} ejercicios`, inBlock({ items: many(n, (i) => item({ key: `i${i}` })) }))
for (const n of [20, 21]) add(`${n} bloques`, { schema: 1, blocks: many(n, (i) => block({ key: `b${i}` })) })
add('llave repetida', inBlock({ items: [item(), item()] }))
add('llave repetida en otro bloque', { schema: 1, blocks: [block({ items: [item()] }), block({ key: 'b2', items: [item()] })] })
add('bloque repetido', { schema: 1, blocks: [block(), block()] })
add('misma llave en bloque y ejercicio', inBlock({ key: 'i1', items: [item()] }))
for (const content of [{}, null, [], 5, 'x', { schema: 1 }, { schema: 2, blocks: [] }, { schema: '1', blocks: [] }, { schema: 1, blocks: [] }, { schema: 1, blocks: {} }, { schema: 1, blocks: [null] }, { schema: 1, blocks: [], otro: 1 }]) add(`contenido ${JSON.stringify(content)}`, content)
// Tamaño: justo antes y justo después de los 100,000 bytes que permite la base.
const big = (each, last) => ({ schema: 1, blocks: many(5, (b) => block({ key: `b${b}`, items: many(40, (i) => item({ key: `i${b}_${i}`, notes: 'n'.repeat(b === 4 && i === 39 ? last : each) })) })) })
const fits = (each, last) => contentSchema.safeParse(big(each, last)).success
const each = many(500, (n) => n + 1).findLast((n) => fits(n, 1))
const last = many(500, (n) => n + 1).findLast((n) => fits(each, n))
if (!each || !last || last === 500) throw new Error('Los casos de tamaño no cruzan el límite')
for (const n of [last - 1, last, last + 1]) add(`tamaño ${n}`, big(each, n))

// Pasa por JSON, igual que al guardar: así desaparecen los `undefined`.
const sent = cases.map(([name, content]) => [name, JSON.parse(JSON.stringify(content))])
const folder = mkdtempSync(join(tmpdir(), 'rutina-'))
const ask = (part) => {
  const file = join(folder, 'casos.sql')
  writeFileSync(file, `select string_agg(case when training.valid_workout_content(c) then '1' else '0' end, '' order by n) as r from jsonb_array_elements($casos$${JSON.stringify(part)}$casos$::jsonb) with ordinality t(c, n);`)
  const out = execFileSync('supabase', ['db', 'query', '--linked', '-f', file], { cwd: '..', encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] })
  return out.match(/"r":\s*"([01]+)"/)[1]
}
try {
  const zod = ([, content]) => (contentSchema.safeParse(content).success ? '1' : '0')
  const base = ask(sent.map(([, content]) => content))
  const wrong = sent.filter((c, i) => zod(c) !== base[i]).map((c) => `${c[0]}: Zod ${zod(c)}, base ${base[sent.indexOf(c)]}`)
  console.log(`${sent.length} casos · aceptados por la base: ${[...base].filter((c) => c === '1').length} · diferencias: ${wrong.length}`)
  if (wrong.length) { console.log(wrong.join('\n')); process.exitCode = 1 }
} finally { rmSync(folder, { recursive: true, force: true }) }
