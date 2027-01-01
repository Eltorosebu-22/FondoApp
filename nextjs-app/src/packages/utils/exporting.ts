import type { ExportInterface } from '@/packages/supabase/services/apiExport'
import type { CatalogInterface, ItemInterface } from '@/packages/types/WorkoutInterface'
import { dayOf, timeOf } from './dates'
import { EXERCISE_COLUMNS, WORKOUT_COLUMNS } from './importing'
import type { Cell, SheetInterface } from './xlsx'
import { blockText, editRange, itemText, loadText, mapRange, type WeightUnit } from './workout'

const kilos = (grams: number | null) => (grams === null ? null : grams / 1000)
const STATUS: Record<string, string> = { scheduled: 'Por hacer', completed: 'Hecha', requested: 'Solicitada', confirmed: 'Confirmada', cancelled: 'Cancelada', declined: 'Rechazada', expired: 'Vencida', started: 'Empezada' }
const MOVEMENT: Record<string, string> = { paid: 'Pago', failed: 'Pago rechazado', refunded: 'Devolución', disputed: 'Aclaración con el banco' }
const METHOD: Record<string, string> = { transfer: 'Transferencia', cash: 'Efectivo', other: 'Otro' }
const word = (status: string) => STATUS[status] ?? status

export const exerciseRows = (catalog: CatalogInterface): Cell[][] => {
  const muscle = new Map(catalog.muscles.map((m) => [m.code, m.name]))
  const group = new Map(catalog.groups.map((g) => [g.code, g.name]))
  return catalog.exercises.filter((e) => e.mine).map((e) => {
    const names = (role: string) => e.muscles.filter((m) => m.role === role).map((m) => muscle.get(m.code)).join(', ')
    return [e.name, group.get(e.group), names('primary'), names('secondary'), e.equipment.join(', '), e.videoUrl, e.notes]
  })
}

// Carga escrita como la entiende el importador; lo que no, en palabras.
const loadCell = (item: ItemInterface, unit: WeightUnit): string => {
  const { load } = item
  if (load?.unit === 'pct_1rm' && load.value !== undefined) return `${editRange(load.value)}%`
  if (load?.unit === 'rpe' && load.value !== undefined) return `RPE ${editRange(load.value)}`
  return loadText(load, unit)
}

// Hojas de Rutinas y Ejercicios con los títulos de la plantilla: se pueden volver a importar.
export const exportSheets = (data: ExportInterface, unit: WeightUnit): SheetInterface[] => {
  const zone = data.organization.timezone
  const types = new Map(data.catalog.disciplines.map((d) => [d.code, d.name]))
  const kind = (code: string) => types.get(code) ?? code
  const day = (at: string | null) => (at ? dayOf(at, zone) : null)
  const exercise = new Map(data.catalog.exercises.map((e) => [e.id, e.name]))
  const people = new Map([...data.people.filter((p) => p.isActive).map((p) => [p.id, p.name] as const), [data.userId, data.me.full_name] as const])
  const everyone = new Map(data.people.map((p) => [p.id, p.name]))
  const { profile, contact } = data
  // Se numeran para que el coach distinga los pagos de cada quien sin saber quién era.
  const payer = (id: string) => {
    const at = data.erased.indexOf(id)
    return at < 0 ? everyone.get(id) ?? 'Ya no entrena contigo' : `Atleta que cerró su cuenta${data.erased.length > 1 ? ` ${at + 1}` : ''}`
  }
  const facts: [string, Cell | string[]][] = [
    ['Nombre', data.me.full_name], ['WhatsApp de tu cuenta', data.me.contact_whatsapp], ['País', data.me.country], ['Ciudad de tu cuenta', data.me.city], ['Cuenta creada', day(data.me.created_at)],
    ['Negocio', data.organization.name], ['Zona horaria', zone],
    ['Nombre público', profile?.brand_name], ['Enlace del perfil', profile?.slug], ['Sobre ti', profile?.bio], ['Lo que entrenas', profile?.specialties.map(kind)], ['Años de experiencia', profile?.years_experience],
    ['Ciudad', profile?.city], ['Estudios', profile?.education], ['Experiencia deportiva', profile?.sports_experience], ['Forma de entrenar', profile?.methodology], ['Idiomas', profile?.languages],
    ['Redes', Object.values((profile?.social_links ?? {}) as Record<string, string>)],
    ['WhatsApp de contacto', contact?.contact_whatsapp], ['Correo de contacto', contact?.contact_email], ['Mensaje del chat', contact?.whatsapp_greeting], ['Horario en que respondes', contact?.reply_hours], ['Enlace para reservar', contact?.booking_url], ['Sala de video', contact?.video_room_url],
    ...data.certifications.map((c): [string, Cell] => ['Certificación', [c.name, c.issuer, c.year].filter(Boolean).join(', ')]),
    ...data.terms.map((x): [string, Cell] => ['Términos aceptados', `${x.terms_version}, ${day(x.accepted_at)}`]),
  ]
  const workouts = data.workouts.flatMap((w) => w.content.blocks.flatMap((b) => b.items.map((item): Cell[] => [
    w.title, kind(w.discipline_code), b.name, item.exercise_id ? exercise.get(item.exercise_id) : null, item.sets === undefined ? item.set_list?.length : editRange(item.sets),
    typeof item.reps === 'string' ? item.reps : editRange(item.reps), loadCell(item, unit), editRange(item.distance_m),
    item.duration_ms === undefined ? null : editRange(mapRange(item.duration_ms, (ms) => Number((ms / 60_000).toFixed(3)))), item.rest_ms === undefined ? null : item.rest_ms / 1000, item.notes, itemText(item, unit), blockText(b),
  ])))
  const results = data.logs.flatMap((log): Cell[][] => {
    const base = [people.get(log.athlete_user_id), day(log.completed_at), log.title, Math.round(log.duration_s / 60), log.rpe, log.notes]
    const sets = [...log.set_results].sort((a, b) => a.set_no - b.set_no || a.segment_no - b.segment_no)
    return sets.length ? sets.map((s) => [...base, s.exercise_id ? exercise.get(s.exercise_id) ?? 'Otro ejercicio' : null, s.set_no, s.reps, kilos(s.load_g), s.distance_m, s.duration_ms === null ? null : s.duration_ms / 1000, s.calories, s.rir]) : [base]
  })
  return [
    { name: 'Tu cuenta', widths: [28, 60], rows: [['Dato', 'Valor'], ...facts.map(([label, value]): Cell[] => [label, Array.isArray(value) ? value.join(', ') : value])] },
    { name: 'Atletas', widths: [30, 14, 20], rows: [['Nombre', 'Estado', 'WhatsApp'], ...data.people.map((p): Cell[] => [p.name, p.isActive ? 'Activo' : 'Congelado', p.whatsapp])] },
    { name: 'Rutinas', widths: [28, 12, 20, 28, 9, 12, 16, 14, 14, 13, 30, 34, 24], rows: [[...WORKOUT_COLUMNS, 'Completo', 'Formato del bloque'], ...workouts] },
    { name: 'Ejercicios', widths: [30, 14, 34, 34, 24, 44, 50], rows: [[...EXERCISE_COLUMNS], ...exerciseRows(data.catalog)] },
    { name: 'Asignaciones', widths: [28, 14, 30, 14], rows: [['Atleta', 'Fecha', 'Rutina', 'Estado'], ...data.assignments.map((a): Cell[] => [people.get(a.athlete_user_id), a.scheduled_date, a.title, word(a.status)])] },
    { name: 'Resultados', widths: [28, 12, 28, 12, 12, 34, 28], rows: [['Atleta', 'Fecha', 'Rutina', 'Minutos', 'Esfuerzo', 'Comentario', 'Ejercicio', 'Serie', 'Reps', 'Carga (kg)', 'Distancia (m)', 'Tiempo (s)', 'Calorías', 'Reps en reserva'], ...results] },
    { name: 'Marcas', widths: [28, 30, 14, 14], rows: [['Atleta', 'Ejercicio', '1RM (kg)', 'Fecha'], ...data.maxes.map((m): Cell[] => [people.get(m.athlete), m.name, kilos(m.grams), day(m.at)])] },
    { name: 'Citas', widths: [28, 12, 10, 10, 26, 16, 24, 14], rows: [['Persona', 'Fecha', 'Empieza', 'Termina', 'Cita', 'Tipo', 'Lugar', 'Estado'], ...data.appointments.map((a): Cell[] => [people.get(a.athlete_user_id) ?? 'Otra persona', day(a.starts_at), timeOf(a.starts_at, zone), timeOf(a.ends_at, zone), a.title, a.kind === 'video' ? 'Videollamada' : 'Presencial', a.location_name, a.status === 'scheduled' ? 'Agendada' : word(a.status)])] },
    { name: 'Mensualidades', widths: [28, 14, 14, 16, 12], rows: [['Atleta', 'Fecha', 'Monto (MXN)', 'Cómo pagó', 'Estado'], ...data.payments.map((p): Cell[] => [payer(p.athlete_user_id), p.paid_on, p.amount_cents / 100, METHOD[p.method] ?? p.method, p.voided_at ? 'Anulado' : 'Pagado'])] },
    { name: 'Contenido', widths: [30, 14, 60, 40, 14], rows: [['Título', 'Tipo', 'Texto', 'Video', 'Publicado'], ...data.contents.map((c): Cell[] => [c.title, c.kind === 'tip' ? 'Consejo' : 'Video', c.body, c.video_url, day(c.published_at)])] },
    { name: 'Tu suscripción', widths: [24, 14, 14, 14, 40], rows: [['Movimiento', 'Fecha', 'Monto (MXN)', 'Plan', 'Detalle'],
      ...data.subscriptions.map((s): Cell[] => ['Suscripción', day(s.created_at), null, s.plan_code, `${s.status}, ${s.bill_interval === 'year' ? 'anual' : 'mensual'}${s.current_period_end ? `, pagada hasta ${day(s.current_period_end)}` : ''}`]),
      ...data.consents.map((c): Cell[] => ['Aceptación de cobro', day(c.accepted_at), (c.amount_cents - c.discount_cents) / 100, c.plan_code, `Términos ${c.terms_version}`]),
      ...data.movements.map((m): Cell[] => [MOVEMENT[m.kind] ?? m.kind, day(m.occurred_at), m.amount_cents / 100, null, null])] },
  ]
}

export const exerciseTemplate = (catalog: CatalogInterface): SheetInterface[] => [
  { name: 'Ejercicios', widths: [30, 14, 34, 34, 24, 44, 50], rows: [[...EXERCISE_COLUMNS], ['Sentadilla con pausa', 'Pierna', 'Cuádriceps', '', 'barra, rack', '', 'Baja en 3 segundos y espera 2 abajo']] },
  { name: 'Opciones', widths: [20, 34], rows: [['Grupos', 'Músculos'], ...Array.from({ length: catalog.regions.length + catalog.muscles.length }, (_, i): Cell[] => [catalog.groups[i]?.name, [...catalog.regions, ...catalog.muscles][i].name])] },
]
export const workoutTemplate = (catalog: CatalogInterface): SheetInterface[] => {
  const usable = catalog.exercises.filter((e) => !e.archived && (e.mine || catalog.useAfondo)).map((e) => e.name)
  const types = catalog.disciplines.filter((d) => d.inUse).map((d) => d.name)
  const [first = 'Fuerza'] = types
  const [a = 'Sentadilla', b = 'Peso muerto'] = usable
  return [
    { name: 'Rutinas', widths: [24, 12, 20, 30, 9, 12, 16, 14, 14, 13, 30], rows: [[...WORKOUT_COLUMNS], ['Pierna A', first, 'Fuerza', a, '4', '6 a 8', '80 kg', '', '', '120', ''], ['Pierna A', first, 'Fuerza', b, '3', '5', '75%', '', '', '180', 'Espalda firme']] },
    { name: 'Opciones', widths: [14, 40], rows: [['Tipos', 'Ejercicios que puedes usar'], ...Array.from({ length: Math.max(types.length, usable.length) }, (_, i): Cell[] => [types[i], usable[i]])] },
  ]
}
