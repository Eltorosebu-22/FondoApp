import { useSyncExternalStore } from 'react'
import { onThemeChange, readIsDark, readTheme, saveTheme, type Theme } from '@/packages/utils/theme'

export const useTheme = () => ({ theme: useSyncExternalStore<Theme>(onThemeChange, readTheme, () => 'auto'), isDark: useSyncExternalStore(onThemeChange, readIsDark, () => false), setTheme: saveTheme })
