import { siFacebook, siGoogleanalytics, siTiktok, siYoutube, type SimpleIcon } from "simple-icons";
import type { PlatformCode } from "@/lib/api-types";
import { platformName } from "@/lib/platforms";
import { cn } from "@/lib/utils";

/** Brand marks from Simple Icons (CC0). */
const ICONS: Record<PlatformCode, SimpleIcon> = {
  FACEBOOK: siFacebook,
  YOUTUBE: siYoutube,
  TIKTOK: siTiktok,
  GOOGLE_ANALYTICS: siGoogleanalytics,
};

export function PlatformLogo({
  platform,
  className,
  decorative = false,
}: {
  platform: PlatformCode;
  className?: string;
  decorative?: boolean;
}) {
  const icon = ICONS[platform];
  // TikTok's brand colour is black; use currentColor so it stays visible in dark mode.
  const fill = platform === "TIKTOK" ? "currentColor" : `#${icon.hex}`;
  return (
    <svg
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${platformName(platform)} logo`}
      viewBox="0 0 24 24"
      className={cn("h-6 w-6 shrink-0", className)}
    >
      <path d={icon.path} fill={fill} />
    </svg>
  );
}

export function PlatformLabel({ platform, className }: { platform: PlatformCode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <PlatformLogo platform={platform} decorative className="h-4 w-4" />
      <span>{platformName(platform)}</span>
    </span>
  );
}
