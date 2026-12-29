import type { Appearance, CssFontSource } from '@stripe/stripe-js'

// Los campos de la tarjeta viven en un marco de Stripe: no ven nuestras variables de color.
// Se leen ya resueltas (claro u oscuro) y se le pasan como valores.
const readColor = (probe: HTMLElement, name: string): string => {
  probe.style.color = `var(--${name})`
  return getComputedStyle(probe).color
}

export const STRIPE_FONTS: CssFontSource[] = [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700&display=swap' }]

export const stripeLook = (): Appearance => {
  const probe = document.body.appendChild(document.createElement('span'))
  const c = (name: string) => readColor(probe, name)
  const [bg, ink, mute, primary, onPrimary, edge, surface, over, err, ring, link] = ['bg', 'ink', 'mute', 'primary', 'on-primary', 'edge', 'surface', 'surface-over', 'err-ink', 'ring', 'link'].map(c)
  probe.remove()
  return {
    theme: 'flat',
    labels: 'above',
    variables: {
      fontFamily: 'Archivo, Arial, sans-serif', fontSizeBase: '16px', fontLineHeight: '1.5', fontWeightNormal: '400', fontWeightMedium: '600', fontWeightBold: '700',
      colorPrimary: primary, colorBackground: bg, colorText: ink, colorTextSecondary: mute, colorTextPlaceholder: mute, colorDanger: err, colorIcon: mute, iconCardErrorColor: err,
      borderRadius: '18px', spacingUnit: '4px', gridRowSpacing: '16px', gridColumnSpacing: '12px',
    },
    rules: {
      '.Label': { fontSize: '14px', lineHeight: '20px', fontWeight: '600', color: ink, marginBottom: '6px' },
      '.Input': { backgroundColor: bg, border: `1px solid ${edge}`, boxShadow: 'none', padding: '14px 16px', fontSize: '16px', lineHeight: '22px' },
      '.Input:focus': { border: `2px solid ${link}`, padding: '13px 15px', boxShadow: `0 0 0 3px ${ring}`, outline: 'none' },
      '.Input--invalid': { border: `2px solid ${err}`, padding: '13px 15px', color: ink, boxShadow: 'none' },
      '.Error': { fontSize: '14px', lineHeight: '20px', color: err, marginTop: '6px' },
      '.Tab': { backgroundColor: surface, border: '2px solid transparent', boxShadow: 'none', color: ink },
      '.Tab:hover': { backgroundColor: over, color: ink },
      '.Tab--selected': { backgroundColor: primary, border: `2px solid ${primary}`, color: onPrimary, boxShadow: 'none' },
      '.Tab--selected:hover': { backgroundColor: primary, color: onPrimary },
      '.TabLabel--selected': { color: onPrimary },
      '.TabIcon--selected': { fill: onPrimary },
      '.TermsText': { fontSize: '14px', lineHeight: '20px', color: mute },
    },
  }
}
