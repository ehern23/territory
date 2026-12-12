/**
 * How Territory says hello to someone coming back, the way Claude and ChatGPT
 * do: a few warm words for the hour and the day, with their name, and nothing
 * else. A first visit is met with "Welcome to your territory." instead
 * (guide/Arrival).
 *
 * It reads the visitor's own clock, not the sky, so a late night is a late
 * night whatever hour the forest is showing. The pick holds for the hour, so
 * a reload doesn't reshuffle it, and changes from one visit to the next.
 */

type Line = (name: string | null) => string;

/** ", Sam" or nothing. */
const to = (name: string | null) => (name ? `, ${name}` : "");

const BANDS: { from: number; to: number; lines: Line[] }[] = [
  {
    from: 0,
    to: 4,
    lines: [() => "Hello, night owl", (n) => `Burning the midnight oil${to(n)}?`, (n) => `Up late${to(n)}?`, (n) => `Still up${to(n)}?`],
  },
  {
    from: 4,
    to: 7,
    lines: [(n) => `You’re up early${to(n)}`, (n) => `Early start${to(n)}?`, (n) => `Good morning${to(n)}`],
  },
  {
    from: 7,
    to: 12,
    lines: [(n) => `Good morning${to(n)}`, (n) => `Morning${to(n)}`, (n) => `Coffee and accounts${to(n)}?`, (n) => `Good morning${to(n)}`],
  },
  {
    from: 12,
    to: 17,
    lines: [(n) => `Good afternoon${to(n)}`, (n) => `Afternoon${to(n)}`, (n) => `Back at it${to(n)}`, (n) => `Good afternoon${to(n)}`],
  },
  {
    from: 17,
    to: 21,
    lines: [(n) => `Good evening${to(n)}`, (n) => `Evening${to(n)}`, (n) => `Wrapping up the day${to(n)}?`],
  },
  {
    from: 21,
    to: 24,
    lines: [() => "Hello, night owl", (n) => `Evening${to(n)}`, (n) => `Still at it${to(n)}?`],
  },
];

/** Said at any hour, now and then, so it doesn't always lead with the time. */
const ANY: Line[] = [(n) => `Welcome back${to(n)}`, (n) => `Good to see you${to(n)}`, (n) => `Hey there${to(n)}`];

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A small, even hash: the same hour gives the same pick. */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

export function greeting(now: Date, name?: string | null): string {
  const who = name?.trim() || null;
  const hour = now.getHours();
  const day = now.getDay();
  const seed = hash(`${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${hour}`);
  const band = BANDS.find((b) => hour >= b.from && hour < b.to)!;
  const pool = [...band.lines];
  // The day itself, in waking hours: the start of the week, the end of it, the weekend.
  if (hour >= 6 && hour < 21) {
    if (day === 1 && hour < 12) pool.push((n) => `Happy Monday${to(n)}`);
    if (day === 5) pool.push((n) => `Happy Friday${to(n)}`);
    if (day === 0 || day === 6) pool.push((n) => `Happy ${DAYS[day]}${to(n)}`, (n) => `Working the weekend${to(n)}?`);
  }
  // Mostly the hour; about one visit in five, a plain hello.
  const lines = seed < 0.2 && hour >= 6 && hour < 22 ? ANY : pool;
  const said = lines[Math.floor(hash(`${seed}`) * lines.length)](who);
  // "Evening" alone is curt; without a name it is "Good evening".
  return /^(Morning|Afternoon|Evening)$/.test(said) ? `Good ${said.toLowerCase()}` : said;
}
