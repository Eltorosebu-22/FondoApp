import { useLocalSearchParams } from 'expo-router'
import { AppointmentView } from '@/packages/components/AppointmentView'

export default function AppointmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <AppointmentView id={id} />
}
