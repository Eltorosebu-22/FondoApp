import '@/packages/i18n/i18n'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { Provider } from 'react-redux'
import { PersistGate } from 'redux-persist/integration/react'
import { useQueueSender } from '@/packages/hooks/useStore/useQueueStore'
import { useRemovalSender } from '@/packages/hooks/useStore/useRemovalStore'
import { useSessionWatch } from '@/packages/hooks/useStore/useSessionStore'
import { ClosingView } from '@/packages/components/ClosingView'
import { UpdateView } from '@/packages/components/UpdateView'
import { persistor, store, useAppSelector } from '@/packages/store/store'
import { useTheme } from '@/packages/ui/theme'

SplashScreen.preventAutoHideAsync()

const Routes = () => {
  const { colors } = useTheme()
  const isIn = useAppSelector((s) => s.session.user !== null)
  const isClosing = useAppSelector((s) => s.session.user !== null && Boolean(s.session.closesAt))
  useSessionWatch()
  useRemovalSender()
  const { mustUpdate } = useQueueSender()
  useEffect(() => { SplashScreen.hideAsync() }, [])
  if (mustUpdate) return <UpdateView />
  if (isClosing) return <ClosingView />
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={isIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="rutina/[id]/index" />
        <Stack.Screen name="rutina/[id]/[item]" />
        <Stack.Screen name="cuenta/index" />
        <Stack.Screen name="cuenta/datos" />
        <Stack.Screen name="cuenta/whatsapp" />
        <Stack.Screen name="cuenta/coaches" />
        <Stack.Screen name="cuenta/entrenar" />
        <Stack.Screen name="cuenta/unidades" />
        <Stack.Screen name="cuenta/privacidad" />
        <Stack.Screen name="cuenta/clave" />
        <Stack.Screen name="cuenta/cerrar" />
        <Stack.Screen name="entrenar" />
        <Stack.Screen name="terminar" />
        <Stack.Screen name="sentir" />
        <Stack.Screen name="maximos" />
        <Stack.Screen name="hecha/[id]" />
        <Stack.Screen name="citas" />
        <Stack.Screen name="cita/[id]" />
        <Stack.Screen name="reservar" />
      </Stack.Protected>
      <Stack.Protected guard={!isIn}>
        <Stack.Screen name="entrar" />
        <Stack.Screen name="crear-cuenta" />
        <Stack.Screen name="recuperar" />
      </Stack.Protected>
    </Stack>
  )
}

export default function RootLayout() {
  const [isReady, failed] = useFonts({
    'Archivo-Regular': require('../../assets/fonts/Archivo-Regular.ttf'),
    'Archivo-SemiBold': require('../../assets/fonts/Archivo-SemiBold.ttf'),
    'Archivo-Bold': require('../../assets/fonts/Archivo-Bold.ttf'),
    'Archivo-Wide': require('../../assets/fonts/Archivo-Wide.ttf'),
  })
  if (!isReady && !failed) return null
  return (
    <Provider store={store}>
      <PersistGate persistor={persistor}>
        <StatusBar style="auto" />
        <Routes />
      </PersistGate>
    </Provider>
  )
}
