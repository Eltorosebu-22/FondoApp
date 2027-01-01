// Como lo guarda la base: + y clave del país. Diez números se toman como de México. null = no sirve.
export const toPhone = (text: string): string | null => {
  const digits = text.replace(/\D/g, '')
  if (!digits) return ''
  const phone = !text.trim().startsWith('+') && digits.length === 10 ? `+52${digits}` : text.trim().startsWith('+') ? `+${digits}` : ''
  return /^\+[1-9][0-9]{7,14}$/.test(phone) ? phone : null
}
