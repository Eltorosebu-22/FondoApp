import Image from 'next/image'

// Pantalla de ejemplo, decorativa: lo que muestra ya lo dice el texto de al lado.
export const Phone = ({ name, className = '', eager }: { name: string; className?: string; eager?: boolean }) => (
  <div aria-hidden="true" className={`shrink-0 overflow-hidden rounded-[42px] border-8 border-night bg-white ${className}`}>
    <Image src={`/marca/inicio/${name}.webp`} alt="" width={780} height={1688} sizes="320px" loading={eager ? 'eager' : 'lazy'} className="h-auto w-full" />
  </div>
)
