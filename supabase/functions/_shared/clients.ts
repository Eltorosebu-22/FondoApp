// Clientes y ayudantes que comparten las Edge Functions de cobro.
import Stripe from 'npm:stripe@23.4.0'
import { createClient } from 'npm:@supabase/supabase-js@2'

export const env = (name: string): string => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Falta el secreto ${name}`)
  return value
}

// Candado: una llave de cobro real solo sirve si el proyecto tiene STRIPE_ALLOW_LIVE=true.
export const stripeClient = () => {
  const key = env('STRIPE_SECRET_KEY')
  if (!/^(sk|rk)_test_/.test(key) && Deno.env.get('STRIPE_ALLOW_LIVE') !== 'true') {
    throw new Error('STRIPE_SECRET_KEY no es de prueba')
  }
  return new Stripe(key, {
    apiVersion: '2026-12-16.endive',
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 2,
  })
}

export type Rpc = <T = unknown>(name: string, args?: Record<string, unknown>) => Promise<T>

// Sistema: solo puede ejecutar las funciones de billing que tienen grant a service_role.
export const systemRpc = (): Rpc => {
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })
  return async <T>(name: string, args = {}) => {
    const { data, error } = await db.schema('billing').rpc(name, args)
    if (error) throw new Error(`${name}: ${error.message}`)
    return data as T
  }
}

// En nombre del coach: la base valida su token y aplica RLS.
export const userClient = (authorization: string) =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false },
    global: { headers: { Authorization: authorization } },
  })

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
