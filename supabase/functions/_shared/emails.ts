// Los dos correos de Afondo. Todo dato de una persona pasa por `esc`.
export type Email = { subject: string; text: string; html: string }
export type Reminder = { name: string; items: { when: string; title: string; coach: string; place: string }[] }
export type Charge = { name: string; kind: 'trial_end' | 'renewal'; plan: string; interval: 'month' | 'year'; amount_cents: number; date: string }

const esc = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()

const build = (subject: string, lines: string[], button: { label: string; url: string }, foot: string): Email => ({
  subject: oneLine(subject),
  text: [...lines, `${button.label}: ${button.url}`, foot].join('\n\n'),
  html: `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#F4F6FD;font-family:Arial,sans-serif;color:#0E1638">
<div style="max-width:520px;margin:0 auto;padding:28px;background:#FFFFFF;border-radius:16px;font-size:16px;line-height:1.5">
${lines.map((line) => `<p style="margin:0 0 16px">${esc(line)}</p>`).join('\n')}
<p style="margin:24px 0"><a href="${esc(button.url)}" style="display:inline-block;padding:14px 22px;background:#1B3FC4;color:#FFFFFF;border-radius:12px;text-decoration:none">${esc(button.label)}</a></p>
<p style="margin:0;font-size:14px;color:#56618A">${esc(foot)}</p>
</div></body></html>`,
})

export const reminderEmail = (data: Reminder, appUrl: string): Email => {
  const [first] = data.items
  const one = data.items.length === 1
  return build(
    one ? `Mañana tienes cita con ${first.coach}` : `Mañana tienes ${data.items.length} citas`,
    [`Hola, ${data.name}:`, ...data.items.map((i) => `${i.when}. ${i.title} con ${i.coach}. ${i.place}.`), 'Si no puedes ir, cancela con tiempo desde Afondo.'],
    { label: one ? 'Ver mi cita' : 'Ver mis citas', url: `${appUrl}/citas` },
    'Puedes apagar estos correos en Avisos, dentro de tu cuenta.',
  )
}

export const chargeEmail = (data: Charge, appUrl: string): Email => {
  const amount = `MX$${(data.amount_cents / 100).toLocaleString('es-MX', { minimumFractionDigits: data.amount_cents % 100 ? 2 : 0 })}`
  const period = data.interval === 'year' ? 'año' : 'mes'
  return build(
    data.kind === 'trial_end' ? `Tu prueba termina pronto: ${amount} el ${data.date}` : `Tu plan se renueva: ${amount} el ${data.date}`,
    [
      `Hola, ${data.name}:`,
      data.kind === 'trial_end'
        ? `Tu prueba gratis termina el ${data.date}. Ese día se cobran ${amount} a tu tarjeta por el plan ${data.plan}.`
        : `Tu plan ${data.plan} se renueva el ${data.date}. Ese día se cobran ${amount} a tu tarjeta.`,
      `Después se renueva cada ${period}, hasta que canceles.`,
      `Si no quieres seguir, cancela antes de esa fecha en Configuración, Suscripción, Cancelar. No se te cobrará.`,
    ],
    { label: 'Ver o cancelar mi suscripción', url: `${appUrl}/configuracion/suscripcion` },
    'Te avisamos antes de cada cobro. Este correo no se puede apagar.',
  )
}
