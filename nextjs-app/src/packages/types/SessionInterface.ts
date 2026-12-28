export interface SessionInterface {
  userId: string
  tenantId: string
  name: string
  brand: string
  timezone: string
  weightUnit: 'kg' | 'lb'
  distanceUnit: 'km' | 'mi'
  weekStart: 'monday' | 'sunday'
  plan: { code: string; name: string; maxAthletes: number }
  athletes: number
  hasUnread: boolean
}

export interface UnitsInterface { weight: 'kg' | 'lb'; distance: 'km' | 'mi'; weekStart: 'monday' | 'sunday' }
