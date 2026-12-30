// Compara modelos con textos reales, usando las mismas instrucciones y revisión que la función.
//   1. Un texto por archivo en tests/ai-textos/ (01.txt, 02.txt…), sin nombres ni datos de atletas.
//   2. tests/ai-textos/ejercicios.csv con una línea por ejercicio: nombre,grupo (por ejemplo: Sentadilla,legs)
//   3. ANTHROPIC_API_KEY en el entorno. Cada texto es una llamada por modelo y se cobra.
//   node --no-warnings tests/ai-compare.mjs claude-haiku-5-5:0.10:0.50 claude-sonnet-5-6:2:10
//      (modelo : dólares por millón de tokens de entrada : de salida)
// Deja resultados.csv, con columnas vacías para calificar, y un .json por texto y modelo. Nada se sube al repositorio.
// Otra carpeta: AI_TEXTOS=C:/ruta
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { ask, convert } from './ai-load.mjs'

const dir = process.env.AI_TEXTOS ?? fileURLToPath(new URL('./ai-textos/', import.meta.url))
const models = process.argv.slice(2).map((arg) => { const [name, input, output] = arg.split(':'); return { name, input: Number(input), output: Number(output) } })
if (!models.length || models.some((m) => !(m.input >= 0 && m.output >= 0))) throw new Error('Escribe al menos un modelo:entrada:salida')
const texts = readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()
const exercises = readFileSync(join(dir, 'ejercicios.csv'), 'utf8').split(/\r?\n/).filter(Boolean).map((line, i) => {
  const at = line.lastIndexOf(',')
  return { id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name: line.slice(0, at).trim(), group_code: line.slice(at + 1).trim() }
})
const rows = (list) => list.split(' ').map((code) => ({ code, name: code.replaceAll('_', ' ') }))
const lists = {
  exercises, groups: rows('arms back cardio chest core full_body legs mobility shoulders'),
  muscles: rows('obliques rectus_abdominis transverse_abs lats lower_back rhomboids teres_major biceps_brachii brachialis gastrocnemius soleus lower_chest mid_chest serratus upper_chest brachioradialis forearm_extensors forearm_flexors glute_max glute_med glute_min biceps_femoris semimembranosus semitendinosus adductors hip_flexors tensor_fasciae neck_extensors neck_flexors rectus_femoris vastus_intermedius vastus_lateralis vastus_medialis tibialis_anterior front_delt rear_delt rotator_cuff side_delt lower_traps mid_traps upper_traps triceps_lateral triceps_long triceps_medial'),
}
const client = new Anthropic()
mkdirSync(join(dir, 'resultados'), { recursive: true })
const jobs = texts.flatMap((file) => models.map((model) => ({ file, model })))
const results = new Map()
let next = 0
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < jobs.length) {
    const { file, model } = jobs[next++]
    const started = Date.now()
    const row = { texto: file, modelo: model.name, estado: 'ok', segundos: 0, dolares: '', bloques: '', ejercicios: '', no_encontrados: '', por_revisar: '' }
    try {
      const { answer, input, output } = await ask(client, model.name, 16_000, { text: readFileSync(join(dir, file), 'utf8').trim(), ...lists })
      row.dolares = ((input * model.input + output * model.output) / 1e6).toFixed(5)
      const draft = convert(answer, { ...lists, weightUnit: 'kg' })
      if (draft) {
        const items = draft.content.blocks.flatMap((b) => b.items)
        Object.assign(row, { bloques: draft.content.blocks.length, ejercicios: items.length, no_encontrados: Object.keys(draft.missing).length, por_revisar: Object.values(draft.review).flat().length })
      } else row.estado = 'no es una rutina'
      writeFileSync(join(dir, 'resultados', `${file.replace('.txt', '')}-${model.name}.json`), JSON.stringify(draft ?? { motivo: answer.reason }, null, 2))
    } catch (error) { row.estado = error.code ?? error.status ?? error.name }
    row.segundos = ((Date.now() - started) / 1000).toFixed(1)
    results.set(`${file} ${model.name}`, row)
    console.log(file, model.name, row.estado, `${row.segundos}s`)
  }
}))
const SCORE = ['ejercicios_correctos', 'series_y_cargas_correctas', 'cosas_inventadas', 'cosas_perdidas', 'minutos_para_corregir', 'notas']
const done = jobs.map(({ file, model }) => results.get(`${file} ${model.name}`))
if (done.length) writeFileSync(join(dir, 'resultados.csv'), `\uFEFF${[...Object.keys(done[0]), ...SCORE].join(',')}\n${done.map((r) => [...Object.values(r), ...SCORE.map(() => '')].join(',')).join('\n')}\n`)
for (const { name } of models) {
  const mine = done.filter((r) => r.modelo === name)
  console.log(`${name}: ${mine.filter((r) => r.estado === 'ok').length} de ${mine.length} con borrador, US$${mine.reduce((sum, r) => sum + Number(r.dolares), 0).toFixed(4)}`)
}
