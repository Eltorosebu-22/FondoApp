import { router } from 'expo-router'

// Si llegó directo a esta pantalla no hay a dónde volver: va a Hoy.
export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'))
