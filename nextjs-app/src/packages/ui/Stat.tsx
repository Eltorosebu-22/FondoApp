export const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="min-w-0 rounded-card border border-surface bg-bg p-5">
    <p className="font-semibold">{label}</p>
    <p className="wide pt-1 text-[34px] leading-10 tabular-nums">{value}</p>
    {note && <p className="pt-1 text-[14px] leading-5 text-mute">{note}</p>}
  </div>
)
