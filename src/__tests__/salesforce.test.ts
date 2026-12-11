import { describe, expect, it } from "vitest";
import { pkceChallenge, seal, unseal } from "@/lib/salesforce";

describe("Salesforce session cookie", () => {
  it("seals and unseals with the right secret only", async () => {
    const sealed = await seal({ accessToken: "t", instanceUrl: "https://x.my.salesforce.com" }, "secret-a");
    expect(sealed).not.toContain("accessToken");
    expect(await unseal(sealed, "secret-a")).toEqual({ accessToken: "t", instanceUrl: "https://x.my.salesforce.com" });
    expect(await unseal(sealed, "secret-b")).toBeNull();
    expect(await unseal("garbage", "secret-a")).toBeNull();
  });

  it("derives the PKCE challenge as base64url SHA-256 (RFC 7636 example)", async () => {
    expect(await pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
});
