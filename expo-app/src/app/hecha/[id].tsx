import { useLocalSearchParams } from 'expo-router'
import { LogView } from '@/packages/components/LogView'

export default function LogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <LogView id={id} />
}
