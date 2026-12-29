import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png"
      alt=""
      aria-hidden
      className={cn("size-10 shrink-0 object-contain", className)}
    />
  );
}

export function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <BrandMark />
      <span className="flex flex-col leading-none">
        <span className={cn("font-serif text-[22px] tracking-wide", dark ? "text-[#eef7e6]" : "text-foreground")}>
          Hisably
        </span>
        <span className={cn("mt-1 text-[9px] font-semibold uppercase tracking-[0.28em]", dark ? "text-gold-soft" : "text-gold")}>
          Private expenses
        </span>
      </span>
    </span>
  );
}
