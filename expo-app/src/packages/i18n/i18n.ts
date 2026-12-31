import i18next from 'i18next'
import { initReactI18next } from 'react-i18next'
import es from './es.json'

// Solo español en el MVP. Las llaves se escriben como en el panel: {name}.
// eslint-disable-next-line import/no-named-as-default-member
i18next.use(initReactI18next).init({ lng: 'es', resources: { es: { translation: es } }, interpolation: { escapeValue: false, prefix: '{', suffix: '}' } })
