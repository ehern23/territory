import { companyLogo } from "@/data/logos";

/**
 * A company's logo as a small rounded square, like the ones beside a role on
 * LinkedIn. Falls back to the company's initials on a colour of its own.
 */
export function CompanyLogo({ name, size = 28, className = "", radius: r }: { name: string; size?: number; className?: string; radius?: number }) {
  const logo = companyLogo(name);
  const radius = r ?? Math.max(4, Math.round(size * 0.22));
  const style = { width: size, height: size, borderRadius: radius };
  if ("src" in logo) {
    return (
      <span className={`company-logo ${className}`} style={style}>
        {/* Small static tiles from /public; next/image would add nothing here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo.src} alt="" width={size} height={size} draggable={false} decoding="async" />
      </span>
    );
  }
  return (
    <span className={`company-logo company-logo--mono ${className}`} style={{ ...style, background: logo.color, fontSize: Math.round(size * (logo.text.length > 2 ? 0.3 : 0.4)) }}>
      {logo.text}
    </span>
  );
}
