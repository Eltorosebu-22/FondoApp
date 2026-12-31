import { useLocalSearchParams } from 'expo-router'
import { WorkoutView } from '@/packages/components/WorkoutView'

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <WorkoutView id={id} />
}
