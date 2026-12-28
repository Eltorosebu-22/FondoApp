export const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="min-w-0 rounded-card bg-soft p-5">
    <p className="font-semibold text-mute">{label}</p>
    <p className="wide pt-1 text-[30px] leading-9 tabular-nums">{value}</p>
    {note && <p className="pt-1 text-[14px] leading-5 text-mute">{note}</p>}
  </div>
)
