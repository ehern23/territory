/** The guide's one easing: quick to start, long to settle. */
export const GUIDE_EASE = [0.2, 0.8, 0.2, 1] as const;

/** A headline's hyphenated words stay whole ("follow-ups" never ends a line at "follow-"). */
export const unbroken = (line: string) => line.replace(/-(?=\p{L})/gu, "-\u2060");
