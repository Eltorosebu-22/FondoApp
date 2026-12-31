// En el teléfono, `localStorage` lo pone expo-sqlite (ADR-086). Se importa antes que nada que lo use.
import 'expo-sqlite/localStorage/install'

// redux-persist espera promesas.
export const storage = {
  getItem: async (key: string) => localStorage.getItem(key),
  setItem: async (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: async (key: string) => localStorage.removeItem(key),
}
