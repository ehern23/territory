/**
 * Company logos, keyed by a normalised company name (see logoKey).
 *
 * Square tiles, as they appear beside a role on LinkedIn: the company's own
 * app icon where it publishes a sharp one, otherwise its mark drawn from
 * Simple Icons (CC0) in its brand colour, otherwise its initials on its brand
 * colour. Files live in public/logos. Logos are trademarks of their owners and
 * are shown only to identify the real companies the demo names.
 */
export type CompanyLogo = { src: string } | { text: string; color: string };

export function logoKey(name: string) {
  return name
    .toLowerCase()
    .replace(/\+/g, "plus")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");
}

const LOGOS: Record<string, CompanyLogo> = {
  "3m": { src: "/logos/3m.png" },
  "accenture": { src: "/logos/accenture.svg" },
  "adobe": { src: "/logos/adobe.png" },
  "airbnb": { src: "/logos/airbnb.png" },
  "allstate": { text: "A", color: "#0033A0" },
  "americanexpress": { src: "/logos/americanexpress.png" },
  "anthropic": { src: "/logos/anthropic.svg" },
  "atandt": { src: "/logos/atandt.svg" },
  "atlassian": { src: "/logos/atlassian.png" },
  "bankofamerica": { src: "/logos/bankofamerica.png" },
  "baseten": { src: "/logos/baseten.png" },
  "blackrock": { src: "/logos/blackrock.png" },
  "boeing": { src: "/logos/boeing.svg" },
  "bookingholdings": { src: "/logos/bookingholdings.png" },
  "canva": { src: "/logos/canva.png" },
  "capitalone": { src: "/logos/capitalone.png" },
  "carvana": { src: "/logos/carvana.png" },
  "caterpillar": { src: "/logos/caterpillar.png" },
  "chime": { src: "/logos/chime.png" },
  "chipotlemexicangrill": { src: "/logos/chipotlemexicangrill.png" },
  "chobani": { src: "/logos/chobani.png" },
  "cintas": { text: "C", color: "#00529B" },
  "citi": { src: "/logos/citi.png" },
  "cognition": { src: "/logos/cognition.png" },
  "coinbase": { src: "/logos/coinbase.png" },
  "comcast": { text: "C", color: "#1F69FF" },
  "cursor": { src: "/logos/cursor.png" },
  "cvshealth": { text: "CVS", color: "#CC0000" },
  "datadog": { src: "/logos/datadog.png" },
  "databricks": { src: "/logos/databricks.svg" },
  "deloitte": { src: "/logos/deloitte.png" },
  "deltaairlines": { src: "/logos/deltaairlines.png" },
  "discord": { src: "/logos/discord.png" },
  "disney": { src: "/logos/disney.png" },
  "dollargeneral": { src: "/logos/dollargeneral.png" },
  "doordash": { src: "/logos/doordash.svg" },
  "dropbox": { src: "/logos/dropbox.svg" },
  "duolingo": { src: "/logos/duolingo.png" },
  "electronicarts": { src: "/logos/electronicarts.svg" },
  "emerson": { src: "/logos/emerson.png" },
  "equinoxgroup": { text: "EQ", color: "#111111" },
  "etsy": { src: "/logos/etsy.svg" },
  "exa": { src: "/logos/exa.svg" },
  "expediagroup": { src: "/logos/expediagroup.svg" },
  "fedex": { src: "/logos/fedex.svg" },
  "figma": { src: "/logos/figma.svg" },
  "ford": { src: "/logos/ford.png" },
  "foxcorporation": { src: "/logos/foxcorporation.png" },
  "goldmansachs": { src: "/logos/goldmansachs.png" },
  "hcahealthcare": { text: "HCA", color: "#E05929" },
  "hilton": { src: "/logos/hilton.png" },
  "honeywell": { src: "/logos/honeywell.png" },
  "hubspot": { src: "/logos/hubspot.svg" },
  "humana": { src: "/logos/humana.png" },
  "hyatthotels": { text: "H", color: "#1C1C1C" },
  "instacart": { src: "/logos/instacart.png" },
  "intuit": { src: "/logos/intuit.png" },
  "johnsonandjohnson": { src: "/logos/johnsonandjohnson.png" },
  "jpmorganchase": { src: "/logos/jpmorganchase.png" },
  "kaiserpermanente": { text: "KP", color: "#0078B3" },
  "kroger": { src: "/logos/kroger.png" },
  "livenation": { src: "/logos/livenation.png" },
  "lockheedmartin": { src: "/logos/lockheedmartin.png" },
  "lowes": { src: "/logos/lowes.png" },
  "lululemon": { src: "/logos/lululemon.png" },
  "lyft": { src: "/logos/lyft.png" },
  "marriott": { src: "/logos/marriott.svg" },
  "marshmclennan": { src: "/logos/marshmclennan.png" },
  "mastercard": { src: "/logos/mastercard.png" },
  "mayoclinic": { src: "/logos/mayoclinic.png" },
  "mcdonalds": { src: "/logos/mcdonalds.svg" },
  "medtronic": { src: "/logos/medtronic.png" },
  "moderna": { src: "/logos/moderna.png" },
  "netflix": { src: "/logos/netflix.svg" },
  "nike": { src: "/logos/nike.png" },
  "nordstrom": { src: "/logos/nordstrom.png" },
  "notion": { src: "/logos/notion.svg" },
  "novartis": { src: "/logos/novartis.png" },
  "openai": { src: "/logos/openai.png" },
  "paypal": { src: "/logos/paypal.png" },
  "peloton": { src: "/logos/peloton.png" },
  "pepsico": { src: "/logos/pepsico.png" },
  "pfizer": { src: "/logos/pfizer.png" },
  "procterandgamble": { src: "/logos/procterandgamble.png" },
  "progressive": { src: "/logos/progressive.png" },
  "prudentialfinancial": { text: "P", color: "#001F5B" },
  "ramp": { src: "/logos/ramp.png" },
  "reddit": { src: "/logos/reddit.png" },
  "robinhood": { src: "/logos/robinhood.png" },
  "salesforce": { text: "S", color: "#00A1E0" },
  "sandpglobal": { src: "/logos/sandpglobal.png" },
  "schneiderelectric": { src: "/logos/schneiderelectric.svg" },
  "shopify": { src: "/logos/shopify.png" },
  "siemens": { src: "/logos/siemens.png" },
  "snap": { src: "/logos/snap.png" },
  "snowflake": { src: "/logos/snowflake.png" },
  "southwestairlines": { src: "/logos/southwestairlines.png" },
  "spotify": { src: "/logos/spotify.svg" },
  "starbucks": { src: "/logos/starbucks.png" },
  "statefarm": { src: "/logos/statefarm.png" },
  "stripe": { src: "/logos/stripe.png" },
  "sweetgreen": { src: "/logos/sweetgreen.png" },
  "target": { src: "/logos/target.png" },
  "thehomedepot": { text: "HD", color: "#F96302" },
  "thermofisherscientific": { text: "TF", color: "#E71316" },
  "tmobile": { src: "/logos/tmobile.png" },
  "toyotamotornorthamerica": { src: "/logos/toyotamotornorthamerica.svg" },
  "twilio": { src: "/logos/twilio.png" },
  "uber": { src: "/logos/uber.png" },
  "ultabeauty": { src: "/logos/ultabeauty.png" },
  "unilever": { src: "/logos/unilever.png" },
  "unitedhealthgroup": { text: "UH", color: "#002677" },
  "vercel": { src: "/logos/vercel.png" },
  "verizon": { src: "/logos/verizon.svg" },
  "walmart": { src: "/logos/walmart.png" },
  "warbyparker": { src: "/logos/warbyparker.png" },
  "wayfair": { src: "/logos/wayfair.png" },
  "wellsfargo": { src: "/logos/wellsfargo.png" },
  "workday": { text: "W", color: "#0875E1" },
  "zillowgroup": { src: "/logos/zillowgroup.png" },
  "zoom": { src: "/logos/zoom.svg" },
};

/** Hue from the name, so a company without a logo keeps the same colour everywhere. */
function hashColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 42% 38%)`;
}

function initials(name: string) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** What stands in for a logo: the company's initials on a colour of its own. */
export function monogram(name: string) {
  return { text: initials(name), color: hashColor(name) };
}

export function companyLogo(name: string): CompanyLogo {
  return LOGOS[logoKey(name)] ?? monogram(name);
}
