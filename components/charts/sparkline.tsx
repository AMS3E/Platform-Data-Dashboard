"use client";

import { useId } from "react";
import type { SeriesPoint } from "@/lib/api-types";

/**
 * Tiny trend line (no axes) drawn as plain SVG. Missing values are gaps, never zeros. Decorative: the value it
 * illustrates is always shown as text next to it.
 */
export function Sparkline({
  points,
  color = "var(--chart-accent)",
  height = 32,
  className,
  fill = true,
}: {
  points: readonly Pick<SeriesPoint, "value">[];
  color?: string;
  height?: number;
  className?: string;
  fill?: boolean;
}) {
  const gradientId = useId();
  const values = points.map((p) => p.value);
  const numeric = values.filter((v): v is number => v !== null);
  if (numeric.length < 2) return <div className={className} style={{ height }} aria-hidden="true" />;

  const width = 100;
  const min = Math.min(...numeric);
  const max = Math.max(...numeric);
  const span = max - min || 1;
  const pad = 2;
  const x = (i: number) => (values.length === 1 ? width / 2 : (i / (values.length - 1)) * width);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);

  // Split into runs of consecutive values so gaps stay gaps.
  const runs: { i: number; v: number }[][] = [];
  let run: { i: number; v: number }[] = [];
  values.forEach((v, i) => {
    if (v === null) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push({ i, v });
  });
  if (run.length) runs.push(run);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={className}
      style={{ height, width: "100%" }}
      aria-hidden="true"
    >
      {fill ? (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.22} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
      ) : null}
      {runs.map((r, index) => {
        const line = r.map((p, j) => `${j === 0 ? "M" : "L"}${x(p.i).toFixed(2)},${y(p.v).toFixed(2)}`).join(" ");
        const area = `${line} L${x(r[r.length - 1]!.i).toFixed(2)},${height} L${x(r[0]!.i).toFixed(2)},${height} Z`;
        return (
          <g key={index}>
            {fill && r.length > 1 ? <path d={area} fill={`url(#${gradientId})`} /> : null}
            <path d={line} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        );
      })}
    </svg>
  );
}
