import { Pressable, View, type GestureResponderEvent } from 'react-native'
import { Path, Svg } from 'react-native-svg'
import { FELT_COLORS } from './BodyMap'
import { BODY } from './bodyMap.data'

export type Side = keyof typeof BODY
const WIDTH = 215
const SCALE = WIDTH / 288
const REACH = 16
const isZone = (key: string) => key !== 'base' && key !== 'outline'
export const zonesOf = (side: Side): string[] => Object.keys(BODY[side]).filter(isZone)

const DOTS = Object.fromEntries((Object.keys(BODY) as Side[]).map((side) => [side, zonesOf(side).flatMap((zone) =>
  [...BODY[side][zone].matchAll(/M([\d.]+) ([\d.]+)/g)].map(([, x, y]) => ({ zone, x: Number(x), y: Number(y) })))]))
// La zona del punto más cercano al dedo; lejos de todas no marca nada.
const zoneAt = (side: Side, x: number, y: number): string | null => {
  let best: { zone: string | null; gap: number } = { zone: null, gap: REACH ** 2 }
  for (const dot of DOTS[side]) { const gap = (dot.x - x) ** 2 + (dot.y - y) ** 2; if (gap < best.gap) best = { zone: dot.zone, gap } }
  return best.zone
}

// Tocar el dibujo es un atajo: la lista de zonas de abajo hace lo mismo, también con lector de pantalla.
export const BodyPicker = ({ side, felt, selected, onPick }: { side: Side; felt: Record<string, number>; selected: string | null; onPick: (zone: string) => void }) => {
  const press = ({ nativeEvent }: GestureResponderEvent) => {
    const at = nativeEvent as unknown as { locationX?: number; locationY?: number; offsetX?: number; offsetY?: number }
    const zone = zoneAt(side, (at.locationX ?? at.offsetX ?? -99) / SCALE - 4, (at.locationY ?? at.offsetY ?? -99) / SCALE)
    if (zone) onPick(zone)
  }
  return (
    <Pressable accessible={false} aria-hidden tabIndex={-1} importantForAccessibility="no-hide-descendants" onPress={press} style={{ alignSelf: 'center' }}>
      <View style={{ pointerEvents: 'none' }}>
        <Svg width={WIDTH} height={570 * SCALE} viewBox="-4 0 288 570" fill="none" strokeLinecap="round">
          {Object.entries(BODY[side]).map(([zone, d]) => {
            const level = felt[zone] ?? 0
            const isOn = zone === selected
            return <Path key={zone} d={d} stroke={zone === 'outline' ? '#C3CCF2' : isOn && !level ? '#FFFFFF' : FELT_COLORS[level]} strokeWidth={zone === 'outline' ? 2.2 : level || isOn ? 3.6 : 2} />
          })}
        </Svg>
      </View>
    </Pressable>
  )
}
