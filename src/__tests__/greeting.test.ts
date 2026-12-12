import { describe, expect, it } from "vitest";
import { greeting } from "@/domain/greeting";

/** Every hour of a week, from a Sunday. */
const week = Array.from({ length: 7 * 24 }, (_, i) => new Date(2026, 11, 13 + Math.floor(i / 24), i % 24, 20));

describe("the hello for someone coming back", () => {
  it("is a few words, with their name when it is known, and nothing undefined", () => {
    for (const d of week) {
      const said = greeting(d, "Sam");
      expect(said.length).toBeLessThan(40);
      expect(said).not.toMatch(/undefined|null|,\s*$|\.$/);
      if (!said.includes("night owl")) expect(said).toContain("Sam");
      expect(greeting(d, null)).not.toMatch(/undefined|null|, ?[?]?$|^(Morning|Afternoon|Evening)$/);
      expect(greeting(d, "  ")).not.toContain(",  ");
    }
  });

  it("fits the hour: never good morning at night, never night owl in the day", () => {
    for (const d of week) {
      const said = greeting(d, "Sam");
      const h = d.getHours();
      if (h >= 12 || h < 4) expect(said).not.toMatch(/morning|early/i);
      if (h < 12 || h >= 17) expect(said).not.toMatch(/afternoon/i);
      if (h >= 6 && h < 21) expect(said).not.toMatch(/night owl|midnight|up late/i);
      if (h >= 4 && h < 17) expect(said).not.toMatch(/evening/i);
    }
  });

  it("holds for the hour, so a reload doesn't change it, and varies across a week", () => {
    const a = new Date(2026, 11, 14, 9, 5);
    const b = new Date(2026, 11, 14, 9, 55);
    expect(greeting(a, "Sam")).toBe(greeting(b, "Sam"));
    expect(new Set(week.map((d) => greeting(d, "Sam"))).size).toBeGreaterThan(10);
  });

  it("knows the day: Friday and the weekend can be named, never on the wrong day", () => {
    for (const d of week) {
      const said = greeting(d, "Sam");
      if (said.startsWith("Happy ")) expect(said).toContain(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()]);
      if (said.includes("weekend")) expect([0, 6]).toContain(d.getDay());
    }
    expect(week.filter((d) => d.getDay() === 5).some((d) => greeting(d, "Sam") === "Happy Friday, Sam")).toBe(true);
  });
});
