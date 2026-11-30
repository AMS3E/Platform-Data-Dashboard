import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Product mark: the AMS icon. public/brand/ams-mark.png is the rounded square cut out of the full logo,
 * public/brand/Logo-Platform-Data-Dashboard.webp (icon plus "PLATFORM DATA DASHBOARD", unreadable at sidebar size),
 * with transparent corners so it works in light and dark mode. Next.js serves it at the displayed size.
 * Decorative: the link or heading next to it names the product.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/ams-mark.png"
      alt=""
      width={80}
      height={80}
      loading="eager"
      className={cn("h-7 w-7 shrink-0 object-contain", className)}
    />
  );
}
