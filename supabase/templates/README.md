# Correos de cuenta
Los manda Supabase Auth. Los de citas y cobros están en `supabase/functions/_shared/emails.ts`.

Se copian completos en el panel de Supabase, en Authentication, Emails. En un proyecto gratis creado desde el 3 de junio de 2026 primero hay que conectar un SMTP propio (supabase.com/docs/guides/auth/auth-email-templates).

| Archivo | Plantilla en Supabase | Asunto |
|---|---|---|
| `confirmation.html` | Confirm sign up | Confirma tu correo |
| `recovery.html` | Reset password | Cambia tu contraseña |
| `password_changed.html` | Password changed | Cambiaste tu contraseña |
| `mfa_added.html` | Verification method added | Activaste la verificación en dos pasos |
| `mfa_removed.html` | Verification method removed | Se quitó la verificación en dos pasos |

Las tres últimas además se encienden. Lo que va entre `{{ }}` lo llena Supabase: no se toca. `{{ .SiteURL }}` sale de URL Configuration; en producción debe ser el dominio. `{{ .Token }}` es el código de 6 números para la app: en Authentication, Sign In / Providers, Email, el largo del código (Email OTP Length) debe ser 6. Los textos dicen que el enlace vence en 1 hora: si cambia ese ajuste en Supabase, cambia el texto.
