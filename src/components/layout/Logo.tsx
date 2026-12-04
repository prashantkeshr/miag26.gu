export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 select-none" aria-label="MOVI.GURU">
      <span className="font-display font-black text-[22px] leading-none px-1.5 pt-[5px] pb-[3px] rounded-[4px] bg-[var(--tungsten)] text-[var(--tungsten-ink)] tracking-tight">
        MOVI
      </span>
      {!compact && (
        <span className="font-display font-extrabold text-[22px] leading-none text-[var(--light)] tracking-tight">.GURU</span>
      )}
    </span>
  )
}
