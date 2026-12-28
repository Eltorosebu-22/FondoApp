// Recarga completa a propósito: al cerrar sesión no debe quedar nada de la persona en memoria.
export const leaveApp = () => {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- ver arriba
  window.location.href = '/entrar'
}
// Solo rutas propias: '//otro.com' o '/\otro.com' llevarían a otro sitio.
export const ownPath = (path: string | null): string => (path && /^\/[a-z]/.test(path) ? path : '/')
