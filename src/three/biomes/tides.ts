// Artistic semidiurnal tide. Two overlapping harmonics, strongest at full/new moon.
// No location-specific tide predictions or network calls.
export function reconcileTide(solarHours: number, moonPhase: number) {
  const angle = (solarHours * Math.PI) / 6;
  return 0.68 * Math.cos(angle - 4 * Math.PI * moonPhase) + 0.31 * Math.cos(angle);
}
export const coastalClock = { tide: 0 };
