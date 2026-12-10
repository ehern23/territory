import { describe, expect, it } from "vitest";
import { cleanName } from "@/store/persistence";
import { companyLogo, logoKey } from "@/data/logos";
import { PRESETS } from "@/data/profiles";

describe("viewer name", () => {
  it("greets by the first word, capitalised and capped", () => {
    expect(cleanName("  erik hernandez ")).toBe("Erik");
    expect(cleanName("")).toBe("");
    expect(cleanName("   ")).toBe("");
    expect(cleanName("x".repeat(40))).toHaveLength(24);
  });
});

describe("company logos", () => {
  it("normalises names to one key", () => {
    expect(logoKey("AT&T")).toBe(logoKey("at and t"));
    expect(logoKey("Disney+")).toBe("disneyplus");
  });

  it("has a real logo for every example seller and every preset account", () => {
    for (const p of PRESETS) {
      expect("src" in companyLogo(p.profile.company), p.profile.company).toBe(true);
      for (const a of p.seeds) {
        const logo = companyLogo(a.name);
        expect("src" in logo || logo.color.startsWith("#"), a.name).toBe(true);
      }
    }
  });

  it("falls back to initials for unknown companies", () => {
    const logo = companyLogo("Zebra Widgets");
    expect("text" in logo && logo.text).toBe("ZW");
  });
});
