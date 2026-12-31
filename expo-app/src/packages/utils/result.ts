export type AppError = { code: string; message: string }
export type Result<T> = { data: T; error: null } | { data: null; error: AppError }

type RawError = { code?: string; message?: string } | null

type Data<R> = Extract<R, { error: null }> extends { data: infer D } ? D : never

// Capa 1: nunca lanza. Devuelve { data, error }.
export const run = async <R extends { data: unknown; error: RawError }>(query: PromiseLike<R>): Promise<Result<Data<R>>> => {
  try {
    const { data, error } = await query
    if (error) return { data: null, error: { code: error.code ?? '', message: error.message ?? '' } }
    return { data: data as Data<R>, error: null }
  } catch {
    return { data: null, error: { code: 'network', message: '' } }
  }
}

// Capa 2: dentro de try/catch. Abre el resultado o lanza para que lo atrape el catch.
export const unwrap = <T>(result: Result<T>): T => {
  if (result.error) throw result.error
  return result.data
}
