"use client";

import { useState } from "react";
import { companyLogo, monogram } from "@/data/logos";
import { CUBE_LOGOS } from "@/data/cubeLogos";

/**
 * A company's logo as a small rounded square, like the ones beside a role on
 * LinkedIn. Falls back to the company's initials on a colour of its own, also
 * when the picture can't be fetched: a broken-image icon is never shown.
 */
export function CompanyLogo({ name, size = 28, className = "", radius: r }: { name: string; size?: number; className?: string; radius?: number }) {
  const logo = companyLogo(name);
  const src = "src" in logo ? logo.src : null;
  /** The logo that would not load, and how often it has been tried. */
  const [failed, setFailed] = useState({ src: "", times: 0 });
  const tries = failed.src === src ? failed.times : 0;
  const radius = r ?? Math.max(4, Math.round(size * 0.22));
  const style = { width: size, height: size, borderRadius: radius };
  if (src && tries < 2) {
    return (
      <span className={`company-logo ${className}`} style={style}>
        {/* Small static tiles from /public; next/image would add nothing here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={tries}
          src={CUBE_LOGOS[src]?.uri ?? (tries ? `${src}?again` : src)}
          alt=""
          width={size}
          height={size}
          draggable={false}
          decoding="async"
          onError={() => setFailed({ src, times: tries + 1 })}
        />
      </span>
    );
  }
  const mono = "text" in logo ? logo : monogram(name);
  return (
    <span className={`company-logo company-logo--mono ${className}`} style={{ ...style, background: mono.color, fontSize: Math.round(size * (mono.text.length > 2 ? 0.3 : 0.4)) }}>
      {mono.text}
    </span>
  );
}
