import type { ProgramChange, ProgramDayInterface, ProgramInterface, TemplateInterface } from '../types/ProgramInterface.ts'

export const MAX_WEEKS = 24
export { MAX_PER_DAY, WARN_PER_DAY } from './enrollment.ts'
export const PHASES = ['base', 'build', 'peak', 'deload'] as const
export const isPhase = (text: string): text is (typeof PHASES)[number] => (PHASES as readonly string[]).includes(text)
export const daysAt = (program: ProgramInterface, week: number, weekday: number) => program.days.filter((d) => d.week === week && d.weekday === weekday)

// Lo mismo que hará la base, para verlo al instante. gone: lo que se quitó, por si se deshace.
export const applyChange = (program: ProgramInterface, change: ProgramChange, templates: TemplateInterface[], gone: ProgramDayInterface[]): ProgramInterface => {
  const { days, phases } = program
  switch (change.op) {
    case 'rename': return { ...program, title: change.title?.trim() ?? program.title, goal: change.objective?.trim() ?? program.goal }
    case 'phase': return { ...program, phases: phases.with(change.week - 1, change.phase) }
    case 'insert_week': return { ...program, phases: phases.toSpliced(change.week - 1, 0, ''), days: days.map((d) => (d.week >= change.week ? { ...d, week: d.week + 1 } : d)) }
    case 'remove_week': return { ...program, phases: phases.toSpliced(change.week - 1, 1), days: days.filter((d) => d.week !== change.week).map((d) => (d.week > change.week ? { ...d, week: d.week - 1 } : d)) }
    case 'remove': return { ...program, days: days.filter((d) => d.id !== change.id) }
    default: {
      const { id, week, weekday } = change
      const template = change.op === 'add' && templates.find((x) => x.id === change.workout_id)
      const source = template ? { title: template.title, minutes: template.minutes, workoutId: template.id, isCustom: false }
        : (change.op === 'restore' ? gone : days).find((d) => d.id === (change.op === 'copy' ? change.from_id : id))
      return source ? { ...program, days: [...days.filter((d) => d.id !== id), { ...source, id, week, weekday }] } : program
    }
  }
}

// Lo contrario de cada cambio, para "Deshacer".
export const reverseChange = (program: ProgramInterface, change: ProgramChange): ProgramChange[] => {
  const day = 'id' in change ? program.days.find((d) => d.id === change.id) : undefined
  switch (change.op) {
    case 'rename': return [{ op: 'rename', title: program.title, objective: program.goal }]
    case 'phase': return [{ op: 'phase', week: change.week, phase: program.phases[change.week - 1] }]
    case 'insert_week': return [{ op: 'remove_week', week: change.week }]
    case 'remove_week': return [{ op: 'insert_week', week: change.week }, { op: 'phase', week: change.week, phase: program.phases[change.week - 1] },
      ...program.days.filter((d) => d.week === change.week).map((d) => ({ op: 'restore' as const, id: d.id, week: d.week, weekday: d.weekday }))]
    case 'move': return day ? [{ op: 'move', id: day.id, week: day.week, weekday: day.weekday }] : []
    case 'remove': return day ? [{ op: 'restore', id: day.id, week: day.week, weekday: day.weekday }] : []
    default: return [{ op: 'remove', id: change.id }]
  }
}
