// Lo que el coach le corrige a su atleta en un ejercicio (ADR-084).
export interface TechniqueNoteInterface { id: string; exerciseId: string; body: string; day: string; isCurrent: boolean }
export interface TechniqueInterface { athleteId: string; notes: TechniqueNoteInterface[] }
