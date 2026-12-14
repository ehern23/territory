import type { BiomeId } from "@/three/biomes/biomes";
import type { Season } from "@/store/useSeasonStore";

export function HabitatIcon({ id }: { id: BiomeId }) {
  return (
    <svg
      width="43"
      height="38"
      viewBox="0 0 48 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {id === "mountain" ? (
        <>
          <circle cx="35" cy="11" r="5" fill="#ffd790" stroke="none" />
          <path d="M2 32 17 7l9 15 5-6 14 16Z" fill="#98cbd5" fillOpacity=".27" />
          <path d="m11 17 6-10 6 10-5-3-3 3Z" fill="currentColor" />
          <path d="m26 22-7 10M6 35h34M34 24v11m-4-5 4-6 4 6m-10 3 6-7 6 7" />
        </>
      ) : id === "redwood" ? (
        <>
          {[12, 35, 24].map((x, i) => (
            <g key={x} transform={"translate(" + x + " " + [11, 8, 2][i] + ") scale(" + [0.7, 0.8, 1][i] + ")"}>
              <path
                d="M0 0 -6 12 -3 11 -9 21 -5 20 -10 28 0 26 10 28 5 20 9 21 3 11 6 12Z"
                fill={i === 2 ? "#447867" : "#38594d"}
              />
              <path d="M0 13v21M-4 34h8" />
            </g>
          ))}
        </>
      ) : id === "mangrove" ? (
        <>
          <path
            d="M11 20C1 20 3 10 10 11Q11 5 18 7Q24 0 31 8Q39 6 39 12C47 13 43 21 36 20Z"
            fill="#95d69f"
            fillOpacity=".45"
          />
          <path d="M10 35Q13 29 20 26L24 22l-10-9m10 9 10-9m-10-1v16l-4 6m6-13q0 8 11 13m-5-17-8 5M3 31h7m28 0h6M3 35h40" />
        </>
      ) : (
        <>
          {[10, 23, 36].map((x, i) => (
            <g
              key={x}
              transform={"translate(" + x + " " + (i === 1 ? 4 : 11) + ") scale(1 " + (i === 1 ? 1 : 0.75) + ")"}
            >
              <path
                d="M0 30Q-3 20 0 14T1 1M0 26Q-8 24-7 15Q0 18 0 26M0 19Q8 16 7 8Q0 12 0 19M0 11Q-6 10-5 3"
                fill="#71d6cb"
                fillOpacity=".48"
              />
            </g>
          ))}
          <path d="M4 36q5-3 10-1t10 0 10 0 10 0" />
          <circle cx="35" cy="6" r="1.6" />
        </>
      )}
    </svg>
  );
}
export function SeasonIcon({ season }: { season: Season }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      aria-hidden
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      fill="none"
    >
      {season === "Spring" ? (
        <g fill="#ffb6bd" stroke="#ffd6da">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="12" cy="6" rx="3.2" ry="4" transform={"rotate(" + a + " 12 12)"} />
          ))}
          <circle cx="12" cy="12" r="3.8" fill="#ffce68" />
        </g>
      ) : season === "Summer" ? (
        <g stroke="#ffe19c">
          <circle cx="12" cy="12" r="5" fill="#ffcc6a" />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M12 2v2" transform={"rotate(" + i * 45 + " 12 12)"} />
          ))}
        </g>
      ) : season === "Autumn" ? (
        <>
          <path d="M5 18C1 7 12 8 19 2Q24 21 5 18Z" stroke="#ffa665" fill="#d97338" />
          <path d="M3 21 16 8M10 14v-3m0 3h4" stroke="#ffe0a6" />
        </>
      ) : (
        <g stroke="#aee6ff">
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <path key={a} d="M12 12V2m-3 2 3 3 3-3" transform={"rotate(" + a + " 12 12)"} />
          ))}
        </g>
      )}
    </svg>
  );
}
