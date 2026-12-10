import { describe, expect, it } from "vitest";
import { useSoundStore } from "@/audio/sound";

describe("sound", () => {
  it("is off until the viewer turns it on", () => {
    expect(useSoundStore.getState().on).toBe(false);
  });
});
