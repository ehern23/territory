import { planZoom } from "@/domain/zoom";
import { accountViews } from "./selectors";
import { useTerritoryStore } from "./useTerritoryStore";
import { startZoom } from "./useZoomStore";

/** Zoom into the account that is open, or from the territory into its most advanced deal. */
export function zoomHere(): boolean {
  const s = useTerritoryStore.getState();
  return startZoom(planZoom(accountViews(), s.mode === "account" ? s.activeAccountId : null));
}
