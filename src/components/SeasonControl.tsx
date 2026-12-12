"use client";
import { useSeasonStore, seasons } from "@/store/useSeasonStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
export function SeasonControl() {
  const { season, surprises, eruption } = useSeasonStore();
  const calm = useTerritoryStore((s) => s.reducedMotion);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between items-center">
        <span className="eyebrow">Season</span>
        {!calm && (
          <button
            type="button"
            className="text-xs text-paper-80 hover:underline"
            onClick={() => useSeasonStore.setState({ eruption: !eruption })}
          >
            {eruption ? "Stop eruption" : "Wake the peaks"}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {seasons.map((s) => (
          <button
            type="button"
            key={s}
            aria-pressed={season === s}
            className={"chip " + (season === s ? "is-active" : "")}
            onClick={() => useSeasonStore.setState({ season: s })}
          >
            {s}
          </button>
        ))}
      </div>
      {!calm && (
        <label className="flex gap-2 text-xs items-center">
          <input
            type="checkbox"
            checked={surprises}
            onChange={(e) => useSeasonStore.setState({ surprises: e.target.checked })}
          />
          Rare eruptions while exploring
        </label>
      )}
    </div>
  );
}
