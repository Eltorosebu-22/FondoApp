import { Path, Svg } from 'react-native-svg'

const GAP = 3
// Un escalón por serie, de abajo hacia arriba; el último es amarillo (brand.md §6). Va siempre junto a "Serie 3 de 5".
export const Pyramid = ({ total, done }: { total: number; done: number }) => {
  const tall = (92 - GAP * (total - 1)) / total
  const row = (i: number) => {
    const bottom = 92 - i * (tall + GAP)
    const top = bottom - tall
    const half = (y: number) => (y / 92) * 56
    return `M${56 - half(top)} ${top}H${56 + half(top)}L${56 + half(bottom)} ${bottom}H${56 - half(bottom)}Z`
  }
  return (
    <Svg width={104} height={86} viewBox="0 0 112 92" aria-hidden>
      {Array.from({ length: total }, (_, i) => <Path key={i} d={row(i)} fill={i >= done ? '#5F7AE0' : i === total - 1 ? '#FFD21F' : '#FFFFFF'} />)}
    </Svg>
  )
}
