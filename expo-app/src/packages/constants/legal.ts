// La misma versión que `constants/legal` del panel web: cambian juntas.
export const TERMS_VERSION = '2026-12-borrador-9'
const SITE = process.env.EXPO_PUBLIC_SITE_URL ?? ''
export const TERMS_URL = `${SITE}/terminos`
export const PRIVACY_URL = `${SITE}/privacidad`
