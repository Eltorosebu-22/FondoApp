import { useTranslations } from 'next-intl'
import type { ContactInterface } from '@/packages/types/SettingsInterface'
import { Avatar, Card } from '@/packages/ui/Layout'
import { NavIcon } from '@/packages/ui/NavIcon'

// Lo que ve el atleta en su app. Es una muestra: aquí no se toca nada.
export const ContactPreview = ({ name, form, digits }: { name: string; form: ContactInterface; digits: string }) => {
  const t = useTranslations('settings.contact')
  return (
    <div className="flex flex-col gap-2">
      <p className="text-mute">{t('preview')}</p>
      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3"><Avatar name={name} /><div className="min-w-0"><strong className="block break-words">{name}</strong>{form.replyHours && <span className="block text-[14px] leading-5 break-words text-mute">{form.replyHours}</span>}</div></div>
          {form.visibility === 'nobody' || !digits ? <p className="text-mute">{t(digits ? 'hidden' : 'noPhone')}</p> : (
            <><span className="flex min-h-12 items-center justify-center gap-2.5 rounded-full bg-primary font-bold text-on-primary"><NavIcon name="chat" size={20} />WhatsApp</span>
              {form.greeting && <p className="rounded-[18px] bg-surface px-4 py-3 break-words">{form.greeting}</p>}
              <span className="text-[14px] leading-5 break-all text-mute">wa.me/{digits}</span></>
          )}
        </div>
      </Card>
    </div>
  )
}
