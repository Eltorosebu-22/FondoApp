export const Accept = ({ text, checked, onAccept }: { text: string; checked: boolean; onAccept: (on: boolean) => void }) => (
  <label className="flex cursor-pointer items-start gap-3 rounded-field border border-edge p-4">
    <input type="checkbox" checked={checked} onChange={(e) => onAccept(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-(--color-primary)" /><span>{text}</span>
  </label>
)
