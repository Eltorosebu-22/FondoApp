import type { BillingInterface, Interval, PlanInterface } from '@/packages/types/BillingInterface'

const OPEN = ['trialing', 'active', 'past_due']
// Una suscripción que todavía se puede cambiar o cancelar.
export const openSubscription = ({ subscription: s }: BillingInterface) => (s && OPEN.includes(s.status) && !s.isDisputed && !s.rejectedReason ? s : null)
// Igual que billing.prepare_change: subir o pasar a anual aplica hoy; lo demás, al terminar lo pagado.
export const changesNow = (billing: BillingInterface, plan: PlanInterface, interval: Interval): boolean => {
  const sub = openSubscription(billing)
  const old = billing.plans.find((p) => p.code === sub?.plan)
  return sub?.status === 'trialing' || plan.position > (old?.position ?? 0) || (plan.position === old?.position && interval === 'year')
}
