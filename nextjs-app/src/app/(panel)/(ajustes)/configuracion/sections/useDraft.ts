import { useState } from 'react'

// Borrador de una sección: lo guardado más lo que se ha cambiado.
export const useDraft = <T extends object>(saved: T) => {
  const [changes, setChanges] = useState<Partial<T>>({})
  const form = { ...saved, ...changes }
  return { form, isDirty: JSON.stringify(form) !== JSON.stringify(saved), set: (part: Partial<T>) => setChanges({ ...changes, ...part }), reset: () => setChanges({}) }
}
