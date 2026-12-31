export const isOlder = (mine: string, min: string): boolean => {
  const [a, b] = [mine, min].map((v) => v.split('.').map(Number))
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0)
  return false
}
