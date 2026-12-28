import { createTranslator } from 'next-intl'
import { messages } from './messages'

type Section = keyof typeof messages

// Para componentes de servidor: los textos son estáticos, no dependen de la petición.
export const texts = <S extends Section>(namespace: S) =>
  createTranslator({ locale: 'es-MX', messages, namespace })
