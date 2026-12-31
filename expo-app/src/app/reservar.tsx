import { useLocalSearchParams } from 'expo-router'
import { BookView } from '@/packages/components/BookView'

export default function BookScreen() {
  const { mover } = useLocalSearchParams<{ mover?: string }>()
  return <BookView moving={mover} />
}
