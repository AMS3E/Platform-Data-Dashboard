"use client";

import { useState } from "react";
import type { PlatformCode } from "@/lib/api-types";
import { cn } from "@/lib/utils";
import { PlatformLogo } from "./platform-logo";

const SIZES = {
  sm: { box: "h-6 w-6", logo: "h-3.5 w-3.5", px: 24 },
  md: { box: "h-8 w-8", logo: "h-4 w-4", px: 32 },
  lg: { box: "h-10 w-10", logo: "h-5 w-5", px: 40 },
} as const;

/**
 * Account avatar. Avatars come from arbitrary platform CDNs, so a plain <img> (allowed by the
 * CSP's img-src https:) is used instead of next/image, which would need every CDN host listed.
 * Falls back to the platform mark when there is no avatar or it fails to load (expired CDN links).
 * With `withPlatform`, a small platform mark is shown on the avatar's corner.
 */
export function AccountAvatar({
  src,
  name,
  platform,
  size = "md",
  withPlatform = false,
}: {
  src: string | null | undefined;
  name: string;
  platform: PlatformCode;
  size?: keyof typeof SIZES;
  withPlatform?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const s = SIZES[size];
  const showImage = !!src && failedSrc !== src;
  const image = showImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      title={name}
      width={s.px}
      height={s.px}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={cn(s.box, "shrink-0 rounded-full bg-muted object-cover ring-1 ring-border")}
    />
  ) : (
    <span className={cn(s.box, "inline-flex shrink-0 items-center justify-center rounded-full bg-muted ring-1 ring-border")}>
      <PlatformLogo platform={platform} decorative className={s.logo} />
    </span>
  );
  if (!withPlatform || !showImage) return image;
  return (
    <span className="relative inline-flex shrink-0">
      {image}
      <span className="absolute -bottom-0.5 -right-0.5 inline-flex rounded-full bg-surface p-[2px]">
        <PlatformLogo platform={platform} decorative className="h-3 w-3" />
      </span>
    </span>
  );
}
