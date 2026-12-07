import { PlatformLogo } from "@/components/platform/platform-logo";
import { PLATFORMS } from "@/lib/platforms";
import { cn } from "@/lib/utils";

// A made-up trend for the picture only: this period (line) against the previous one (dashed).
const CURRENT = [64, 58, 61, 47, 52, 38, 42, 30, 35, 22, 27, 14];
const PREVIOUS = [72, 70, 67, 66, 61, 62, 57, 53, 52, 47, 45, 41];
const path = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${(i * 240) / (ys.length - 1)},${y}`).join(" ");
const LINE = path(CURRENT);

// Donut shares (they sum to 100, the circumference). Offset 25 starts the first one at 12 o'clock.
const SHARES = [
  { value: 38, color: "#3b82f6" },
  { value: 27, color: "#8b5cf6" },
  { value: 20, color: "#38bdf8" },
  { value: 15, color: "#e879f9" },
].map((share, i, all) => ({ ...share, offset: 25 - all.slice(0, i).reduce((sum, s) => sum + s.value, 0) }));

const BARS = [45, 70, 55, 90, 65, 80];

const tile = "rounded-xl border border-white/[0.06] bg-white/[0.04]";

/** Decorative dashboard picture for the sign-in pages (no real data). */
export function DashboardIllustration({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("relative", className)}>
      <div className="rounded-2xl border border-white/10 bg-linear-to-b from-white/[0.08] to-white/[0.02] p-4 shadow-2xl shadow-black/40">
        <div className="mb-4 flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-white/20" />
          <span className="size-2 rounded-full bg-white/20" />
          <span className="size-2 rounded-full bg-white/20" />
          <span className="ml-3 h-2 w-24 rounded-full bg-white/10" />
          <span className="ml-auto h-2 w-12 rounded-full bg-white/10" />
        </div>

        <div className="grid grid-cols-4 gap-2.5">
          {PLATFORMS.map((platform, i) => (
            <div key={platform.code} className={cn(tile, "p-2.5")}>
              <PlatformLogo platform={platform.code} decorative className="size-3.5" />
              <span className="mt-2.5 block h-2.5 rounded-full bg-white/70" style={{ width: `${55 + i * 10}%` }} />
              <span className="mt-1.5 block h-1.5 w-1/2 rounded-full bg-emerald-400/60" />
            </div>
          ))}
        </div>

        <div className="mt-2.5 grid grid-cols-[1fr_auto] gap-2.5">
          <div className={cn(tile, "p-3")}>
            <svg viewBox="0 0 240 90" preserveAspectRatio="none" className="h-28 w-full">
              <defs>
                <linearGradient id="auth-illustration-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#6366f1" stopOpacity="0.45" />
                  <stop offset="1" stopColor="#6366f1" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="auth-illustration-line" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#38bdf8" />
                  <stop offset="1" stopColor="#a78bfa" />
                </linearGradient>
              </defs>
              {[22, 45, 68].map((y) => (
                <line key={y} x1="0" x2="240" y1={y} y2={y} stroke="white" strokeOpacity="0.06" />
              ))}
              <path d={`${LINE} L240,90 L0,90 Z`} fill="url(#auth-illustration-area)" />
              <path
                d={path(PREVIOUS)}
                fill="none"
                stroke="white"
                strokeOpacity="0.25"
                strokeDasharray="4 4"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={LINE}
                fill="none"
                stroke="url(#auth-illustration-line)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>

          <div className={cn(tile, "flex w-28 flex-col items-center justify-between gap-3 p-3")}>
            <svg viewBox="0 0 42 42" className="size-16">
              {SHARES.map((share) => (
                <circle
                  key={share.color}
                  cx="21"
                  cy="21"
                  r="15.915"
                  fill="none"
                  stroke={share.color}
                  strokeWidth="5"
                  strokeDasharray={`${share.value - 1.5} ${100 - share.value + 1.5}`}
                  strokeDashoffset={share.offset}
                />
              ))}
            </svg>
            <div className="flex h-10 w-full items-end justify-between gap-1">
              {BARS.map((height, i) => (
                <span
                  key={i}
                  className="w-full rounded-sm bg-linear-to-t from-blue-500/70 to-violet-400/80"
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -top-3 -right-3 flex items-center gap-2 rounded-full border border-white/10 bg-surface-raised/90 px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
        </span>
        Live
      </div>
    </div>
  );
}
