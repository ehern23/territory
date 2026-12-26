import { beforeEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { LAST_STOP, ZOOM_SECONDS, planZoom, scaleBar, stopAt, stopTime, zoomCaption, zoomProgress } from "@/domain/zoom";
import { isOpenDeal } from "@/domain/commercial";
import { maturityRank } from "@/domain/opportunity";
import { accountViews } from "@/store/selectors";
import { guided, useGuideStore } from "@/store/useGuideStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { closeZoom, openZoomDeal, startZoom, tickZoom, toggleZoom, useZoomStore, zoomBy, zoomClock, zoomTo } from "@/store/useZoomStore";
import { clearOfFruit, getAccountTree } from "@/three/flora/accountTrees";
import { fruitRadius } from "@/three/flora/fruitSize";
import { partFronds } from "@/three/biomes/TidalWorld";
import { softness } from "@/three/focus";
import { zoomPath } from "@/three/zoomPath";
import type { MoviePose } from "@/three/movieShots";

const T = () => useTerritoryStore.getState();
const plan = () => planZoom(accountViews())!;

beforeEach(() => {
  closeZoom();
  T().resetDemo();
  useTerritoryStore.setState({ reducedMotion: false, introDone: true });
});

describe("which deal the zoom goes to", () => {
  it("picks the most advanced open deal, and the largest of those", () => {
    const best = plan();
    for (const v of accountViews())
      for (const o of v.opportunities) {
        if (!o.maturity || !isOpenDeal(o.maturity)) continue;
        expect(maturityRank(o.maturity)).toBeLessThanOrEqual(maturityRank(best.maturity));
        if (o.maturity === best.maturity) expect(v.commercial.dealValues[o.opportunity.id]).toBeLessThanOrEqual(best.value);
      }
  });
  it("stays in the open account when that has a deal", () => {
    const other = accountViews().find((v) => v.account.id !== plan().accountId && v.opportunities.some((o) => isOpenDeal(o.maturity)))!;
    expect(planZoom(accountViews(), other.account.id)!.accountId).toBe(other.account.id);
  });
  it("does not start with nothing to show", () => {
    expect(planZoom([])).toBeNull();
    expect(startZoom(null)).toBe(false);
    expect(guided()).toBe(false);
  });
  it("says something true at every stop", () => {
    const p = plan();
    const views = accountViews();
    const view = views.find((v) => v.account.id === p.accountId)!;
    expect(zoomCaption(1, p, views)!.line).toBe(view.account.name);
    expect(zoomCaption(2, p, views)!.line).toBe(view.units.find((u) => u.unit.id === p.unitId)!.unit.name);
    expect(zoomCaption(3, p, views)!.line).toBe(T().opportunitiesById[p.dealId].name);
    for (let i = 0; i <= LAST_STOP; i++) expect(zoomCaption(i, p, views)!.sub).not.toMatch(/undefined|NaN|\.\./);
    expect(zoomCaption(3, { ...p, dealId: "gone" }, views)).toBeNull();
  });
});

describe("the clock", () => {
  it("always moves inward and reaches each stop on time", () => {
    let last = -1;
    for (let t = 0; t <= ZOOM_SECONDS; t += 0.1) {
      const p = zoomProgress(t);
      expect(p).toBeGreaterThan(last);
      last = p;
    }
    for (let i = 0; i <= LAST_STOP; i++) {
      expect(zoomProgress(stopTime(i))).toBeCloseTo(i);
      expect(stopAt(stopTime(i))).toBe(i);
    }
  });
  it("plays to the end, pauses there, and plays again from the start", () => {
    startZoom(plan());
    for (let i = 0; i < ZOOM_SECONDS * 11; i++) tickZoom(0.1);
    expect([zoomClock.t, useZoomStore.getState().playing]).toEqual([ZOOM_SECONDS, false]);
    toggleZoom();
    expect([zoomClock.t, useZoomStore.getState().playing]).toEqual([0, true]);
  });
  it("goes by hand to a stop, in or out, and never past the ends", () => {
    startZoom(plan());
    zoomTo(2);
    for (let i = 0; i < 200; i++) tickZoom(0.05);
    expect(zoomClock.t).toBeCloseTo(stopTime(2));
    zoomBy(-999);
    for (let i = 0; i < 200; i++) tickZoom(0.05);
    expect(zoomClock.t).toBe(0);
    expect(useZoomStore.getState().playing).toBe(false);
  });
  it("cuts between stills when motion is reduced", () => {
    useTerritoryStore.setState({ reducedMotion: true });
    startZoom(plan());
    expect(useZoomStore.getState().playing).toBe(false);
    zoomTo(3);
    tickZoom(0.016);
    expect(zoomClock.t).toBe(ZOOM_SECONDS);
    // Play turns the pages too: round to the first still, then on to the next.
    for (const stop of [0, 1]) {
      toggleZoom();
      tickZoom(0.016);
      expect([zoomClock.t, useZoomStore.getState().playing]).toEqual([stopTime(stop), false]);
    }
  });
});

describe("standing aside", () => {
  it("changes nothing in the territory", () => {
    const before = JSON.stringify([T().prospectsById, T().opportunitiesById, T().activities]);
    startZoom(plan());
    expect(guided()).toBe(true);
    closeZoom();
    expect(guided()).toBe(false);
    expect(useGuideStore.getState().shot).toBeNull();
    expect(JSON.stringify([T().prospectsById, T().opportunitiesById, T().activities])).toBe(before);
  });
  it("waits for the tour and the day to finish", () => {
    useGuideStore.getState().set({ stage: "day" });
    expect(startZoom(plan())).toBe(false);
    useGuideStore.getState().set({ stage: null });
  });
  it("can end inside the deal", () => {
    const p = plan();
    startZoom(p);
    openZoomDeal();
    expect([T().mode, T().activeAccountId, T().selectedOpportunityId, guided()]).toEqual(["account", p.accountId, p.dealId, false]);
  });
});

describe("the camera's path", () => {
  const pose = (): MoviePose => ({ target: new THREE.Vector3(), distance: 1, polar: 1, azimuth: 0 });
  for (const [name, aspect, compact] of [["wide", 1.78, false], ["phone", 0.46, true]] as const)
    it(`closes in without a cut on a ${name} screen`, () => {
      const path = zoomPath(plan(), aspect, compact)!;
      const [a, b] = [pose(), pose()];
      for (let p = 0; p < LAST_STOP; p += 0.02) {
        path.sample(p, a);
        path.sample(p + 0.02, b);
        expect(b.distance).toBeLessThanOrEqual(a.distance);
        expect(a.target.distanceTo(b.target)).toBeLessThan(a.distance * 0.06);
        expect(Math.abs(a.azimuth - b.azimuth)).toBeLessThan(0.08);
      }
      // The whole cluster fits, with room round it.
      const seen = Math.tan(THREE.MathUtils.degToRad(19)) * path.stops[LAST_STOP].distance * Math.min(1, aspect);
      expect(path.reach).toBeLessThan(seen * 0.8);
    });
  it("has nothing to follow when the deal is gone", () => {
    expect(zoomPath({ ...plan(), dealId: "gone" }, 1.78, false)).toBeNull();
  });
  it("keeps leaves out of the fruit without thinning the crown", () => {
    const p = plan();
    const tree = getAccountTree(p.accountId)!;
    const hang = tree.fruitHang[p.dealId];
    const middle = hang.clone().add(new THREE.Vector3(0, -4.4, 0));
    expect(Math.min(...tree.shape.cards.map((c) => c.center.distanceTo(middle)))).toBeGreaterThan(fruitRadius(p.value, p.maturity));
    const cards = tree.shape.cards;
    expect(clearOfFruit(cards, Object.values(tree.fruitHang)).length).toBeGreaterThan(cards.length * 0.98);
  });
  it("parts the kelp in front of a fruit", () => {
    const hang = new THREE.Vector3(20, 60, 0);
    const wall = partFronds(new THREE.PlaneGeometry(0.4, 0.8, 40, 40).rotateY(Math.PI / 2).translate(0.25, 0.5, 0), [{ hang, azimuth: Math.PI / 2 }], 100);
    const p = wall.getAttribute("position");
    let nearest = Infinity;
    for (let i = 0; i < p.count; i++) nearest = Math.min(nearest, Math.hypot(p.getY(i) * 100 - 56, p.getZ(i) * 100));
    expect(nearest).toBeGreaterThan(4.9 - 1e-3 - 0.05);
  });
  it("is sharp from afar and soft behind a close-up", () => {
    expect([softness(400), softness(20)]).toEqual([0, 1]);
  });
});

describe("the scale bar", () => {
  it("is a round length that fits", () => {
    for (const mpp of [2.1, 0.7, 0.11, 0.024, 0.0031]) {
      const bar = scaleBar(mpp);
      expect(bar.px).toBeLessThanOrEqual(120);
      expect(bar.px).toBeGreaterThan(40);
      expect(bar.label).toMatch(/^[125]0*(\.5)? (km|m|cm)$/);
    }
  });
});
