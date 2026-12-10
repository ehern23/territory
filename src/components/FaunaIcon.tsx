import type { FaunaId } from "@/store/useWildlifeStore";

/**
 * One glyph per wildlife era, drawn in the same line style as the weather
 * icons: a wolf for today's forest, a T. rex skull for the Cretaceous, and
 * an alien for the visitors.
 */
export function FaunaIcon({ fauna, size = 22 }: { fauna: FaunaId; size?: number }) {
  const s = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (fauna === "cretaceous")
    return (
      <svg {...s} aria-hidden>
        <path d="M2.5 9.5C2.5 6 5 4 8.5 4.5L19.5 7.5C21 8 21.6 9.6 21 11.2L18 11.4L17 12.7L16.2 11.6L15 13L14.2 11.8L13 13.2L12.2 12L7 13.6C4.5 13.6 2.5 12 2.5 9.5Z" />
        <path d="M6.2 15L9 14.2L10.3 12.9L11 14.6L12.6 13.6L13.3 15.2L15 14.5L15.6 16L17.2 15.5L18.8 16.4C19.4 16.8 19.2 17.7 18.5 17.9L9.5 19.2C7.5 19.4 6.2 17.4 6.2 15Z" />
        <circle cx="7.8" cy="8.2" r="1.6" />
        <path d="M10.9 8.5c.8-1.1 3.6-.7 4.4.6.4.7-.3 1.2-1.3 1.1-1.3-.1-2.7-.6-3.1-1.7z" />
      </svg>
    );
  if (fauna === "alien")
    return (
      <svg {...s} aria-hidden>
        <path d="M12 2.5C6.8 2.5 4 6 4 10.2C4 15 8.5 21.5 12 21.5C15.5 21.5 20 15 20 10.2C20 6 17.2 2.5 12 2.5Z" />
        <path d="M6.6 10.2C7.2 9.1 9 9.5 10.4 11.4C10.9 12.3 10.5 13 9.6 12.8C8 12.5 6.2 11.4 6.6 10.2Z" fill="currentColor" strokeWidth={1} />
        <path d="M17.4 10.2C16.8 9.1 15 9.5 13.6 11.4C13.1 12.3 13.5 13 14.4 12.8C16 12.5 17.8 11.4 17.4 10.2Z" fill="currentColor" strokeWidth={1} />
        <path d="M11 17.2h2" />
      </svg>
    );
  return (
    <svg {...s} aria-hidden>
      <path d="M6 3L9.5 7.5H14.5L18 3L19.5 9.5L21 13L18.5 13.3L19.5 15.6L16.5 15.7L13.4 20.2L12 21L10.6 20.2L7.5 15.7L4.5 15.6L5.5 13.3L3 13L4.5 9.5Z" />
      <path d="M8.4 11l1.9.8M15.6 11l-1.9.8" />
      <path d="M10.8 17.4h2.4L12 18.8z" fill="currentColor" />
    </svg>
  );
}
