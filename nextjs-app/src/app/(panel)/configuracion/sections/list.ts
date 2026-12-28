export const SECTIONS = ['cuenta', 'contacto', 'avisos', 'preferencias', 'seguridad', 'conexiones'] as const
export type Section = (typeof SECTIONS)[number]
