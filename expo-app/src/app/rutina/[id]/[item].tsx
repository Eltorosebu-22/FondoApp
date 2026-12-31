import { useLocalSearchParams } from 'expo-router'
import { ExerciseView } from '@/packages/components/ExerciseView'

export default function ExerciseScreen() {
  const { id, item } = useLocalSearchParams<{ id: string; item: string }>()
  return <ExerciseView id={id} itemKey={item} />
}
