"use client";
import { useSeasonStore, seasons } from "@/store/useSeasonStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { SeasonIcon } from "./HabitatIcon";
export function SeasonControl() {
  const { season, phase, setPhase, surprises, eruption } = useSeasonStore();
  const calm = useTerritoryStore((s) => s.reducedMotion);
  const lower = Math.floor(phase);
  const label = Number.isInteger(phase) ? season : seasons[lower] + " to " + seasons[lower + 1];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between items-center">
        <span className="eyebrow">Season</span>
        <span className="text-[11.5px] text-paper-80">{label}</span>
      </div>
      <div className="season-rail">
        <input
          aria-label="Season"
          aria-valuetext={label}
          type="range"
          min={0}
          max={3}
          step=".01"
          value={phase}
          onChange={(e) => setPhase(e.target.valueAsNumber)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              setPhase(e.key === "ArrowRight" ? Math.floor(phase) + 1 : Math.ceil(phase) - 1);
            }
          }}
        />
        <div className="flex justify-between">
          {seasons.map((s, i) => (
            <button
              type="button"
              key={s}
              title={s}
              aria-label={s}
              aria-pressed={i === phase}
              onClick={() => setPhase(i)}
              style={{ opacity: 1 - 0.42 * Math.min(1, Math.abs(phase - i)) }}
            >
              <SeasonIcon season={s} />
            </button>
          ))}
        </div>
      </div>
      {!calm && (
        <div className="flex items-center justify-between gap-2 text-[11.5px] text-paper-80">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={surprises}
              onChange={(e) => useSeasonStore.setState({ surprises: e.target.checked })}
            />
            Rare eruptions
          </label>
          <button
            className="py-1 hover:underline"
            type="button"
            onClick={() => useSeasonStore.setState({ eruption: !eruption })}
          >
            {eruption ? "Stop eruption" : "Wake the peaks"}
          </button>
        </div>
      )}
    </div>
  );
}
