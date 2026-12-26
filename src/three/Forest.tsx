"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useUiStore } from "@/store/useUiStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { useExploreStore } from "@/store/useExploreStore";
import { matchesFilter, useAccountViews, type AccountView } from "@/store/selectors";
import { HEALTH_HEX, HEALTH_LABEL } from "@/domain/health";
import { formatDeal } from "@/domain/commercial";
import { AccountTree, type TreeVisualState } from "./flora/AccountTree";
import { FruitCluster, type FruitSpec } from "./flora/Fruit";
import { MAX_LIMBS } from "./flora/floraMaterials";
import { pruneAccountTrees, type AccountTreeModel } from "./flora/accountTrees";
import { LAST_SCENE, MOVIE_SCENES } from "@/components/demo/script";
import { useGuideStore } from "@/store/useGuideStore";
import { placeName, type LabelBox } from "./labelLayout";
import { accountPosition } from "./layout";

/**
 * While the falcon leads (the arrival, the tour, the day), the forest is for watching: trees, limbs and
 * fruit don't answer a click. Its last scene hands the territory over, so
 * there a click on a tree ends the film and opens the account.
 */
function useDemoGate() {
  const leading = useGuideStore((s) => s.stage !== null);
  const locked = useTerritoryStore((s) => s.demo.active && s.demo.step < LAST_SCENE) || leading;
  const pass = useCallback((then: () => void) => {
    const s = useTerritoryStore.getState();
    if (useGuideStore.getState().stage) return;
    if (s.demo.active) {
      if (s.demo.step < LAST_SCENE) return;
      s.exitDemo();
    }
    then();
  }, []);
  return { locked, pass };
}

/**
 * The strategic accounts as trees. Business state flows one way: store →
 * account view → visual targets; the trees ease toward them every frame.
 */

function ForestTree({ view }: { view: AccountView }) {
  const accountId = view.account.id;
  const mode = useTerritoryStore((s) => s.mode);
  const activeAccountId = useTerritoryStore((s) => s.activeAccountId);
  const hoveredAccountId = useTerritoryStore((s) => s.hoveredAccountId);
  const filter = useTerritoryStore((s) => s.filter);
  const focusBusinessUnitId = useTerritoryStore((s) => s.focusBusinessUnitId);
  const selectedOpportunityId = useTerritoryStore((s) => s.selectedOpportunityId);
  const pulses = useTerritoryStore((s) => s.pulses);
  const enterAccount = useTerritoryStore((s) => s.enterAccount);
  const setHovered = useTerritoryStore((s) => s.setHovered);
  const selectOpportunity = useTerritoryStore((s) => s.selectOpportunity);
  const gate = useDemoGate();
  // Pointing at a logo in the rail spotlights its tree: the others step back a little.
  const railHover = useUiStore((s) => s.railHover);

  const position = useMemo(() => accountPosition(accountId), [accountId]);
  const active = mode === "account" && activeAccountId === accountId;
  const hovered = hoveredAccountId === accountId;
  // A question in the command bar lights the trees it is about, in place of the filter.
  const lit = useUiStore((s) => s.lit);
  const matches = lit ? lit.includes(accountId) : matchesFilter(view, filter);

  const stateRef = useRef<TreeVisualState>({
    vitality: view.health.vitality,
    dormant: [],
    spring: [],
    focus: [],
    dim: 0,
    glow: 0,
  });

  // Translate business state into visual targets.
  const st = stateRef.current;
  st.vitality = view.health.vitality;
  st.dormant = new Array(MAX_LIMBS).fill(0);
  st.spring = new Array(MAX_LIMBS).fill(0);
  st.focus = new Array(MAX_LIMBS).fill(1);
  // New growth: a reactivated limb flushes fully; fresh buying intent or hiring
  // flushes the living limbs partway, most on the limb the news is about.
  const flush = view.cues.flush;
  const flushUnits = new Set(
    view.signals.filter((x) => x.evidenceType === "live" && x.sentiment === "positive" && x.businessUnitId).map((x) => x.businessUnitId!),
  );
  view.units.forEach((u, i) => {
    if (i >= MAX_LIMBS) return;
    st.dormant[i] = u.unit.status === "dormant" ? 1 : 0;
    const grow = u.unit.status === "dormant" ? 0 : flush * (flushUnits.has(u.unit.id) ? 0.85 : 0.5);
    st.spring[i] = u.unit.status === "reactivating" ? 1 : grow;
    if (active && focusBusinessUnitId) st.focus[i] = u.unit.id === focusBusinessUnitId ? 1 : 0.25;
  });
  st.dim = mode === "account" ? (active ? 0 : 0.55) : matches ? (railHover && railHover !== accountId ? 0.32 : 0) : 0.82;

  // Brief lift when something good happens to this account.
  const pulseRef = useRef(0);
  const lastPulse = useRef(0);
  // A soft ring that spreads across the ground from the trunk, tinted by
  // what happened: green for growth, warm for fruit, pale for a signal.
  const ripple = useRef<RippleState>({ t: -1, color: RIPPLE_COLOR.growth });
  useEffect(() => {
    const mine = pulses.filter((p) => p.accountId === accountId && p.kind !== "wither");
    const latest = mine[mine.length - 1];
    if (latest && latest.id !== lastPulse.current) {
      lastPulse.current = latest.id;
      pulseRef.current = 1;
      ripple.current.t = 0;
      ripple.current.color = RIPPLE_COLOR[latest.kind as keyof typeof RIPPLE_COLOR] ?? RIPPLE_COLOR.growth;
    }
  }, [pulses, accountId]);
  useFrame((_, dt) => {
    pulseRef.current = Math.max(0, pulseRef.current - dt * 0.6);
    stateRef.current.glow = (hovered && mode === "forest" ? (railHover === accountId ? 0.09 : 0.05) : 0) + pulseRef.current * 0.12;
  });

  const fruit: FruitSpec[] = useMemo(
    () =>
      view.opportunities
        .filter((o) => o.maturity)
        .map((o) => ({
          opportunityId: o.opportunity.id,
          maturity: o.maturity!,
          value: view.commercial.dealValues[o.opportunity.id] ?? 500_000,
        })),
    [view],
  );

  return (
    <AccountTree
      accountId={accountId}
      position={position}
      stateRef={stateRef}
      onSelect={() => gate.pass(() => !active && enterAccount(accountId))}
      onHover={(h) => setHovered(h ? accountId : null)}
    >
      {(model) => (
        <>
          <FruitCluster
            model={model}
            fruit={fruit}
            vitality={view.health.vitality}
            selectedId={active ? selectedOpportunityId : null}
            onSelect={active && !gate.locked ? selectOpportunity : undefined}
          />
          <GroundHalo model={model} visible={hovered || active} />
          <GroundRipple model={model} state={ripple} />
          {mode === "forest" && <TreeLabel view={view} model={model} hovered={hovered} quiet={!matches} />}
          {active && <LimbLabels view={view} model={model} />}
        </>
      )}
    </AccountTree>
  );
}

/** Soft pool of light at the base of a hovered / active tree. */
function GroundHalo({ model, visible }: { model: AccountTreeModel; visible: boolean }) {
  const disc = useRef<THREE.Mesh>(null);
  const material = useMemo(() => {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uOpacity; varying vec2 vUv;
        void main(){ float d = length(vUv - 0.5) * 2.0; float a = smoothstep(1.0, 0.55, d) * smoothstep(0.25, 0.75, d) + smoothstep(0.7, 0.0, d) * 0.35;
        gl_FragColor = vec4(1.0, 0.92, 0.72, a * uOpacity); }`,
    });
    return m;
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    const u = material.uniforms.uOpacity;
    u.value += ((visible ? 0.16 : 0) - u.value) * (1 - Math.exp(-dt * 5));
    // At rest it would still be shaded, invisibly, under all eight trees.
    if (disc.current) disc.current.visible = u.value > 0.001;
  });
  const r = model.shape.trunkRadius * 7;
  return (
    <mesh ref={disc} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.25, 0]} material={material} renderOrder={2} raycast={() => undefined}>
      <planeGeometry args={[r * 2, r * 2]} />
    </mesh>
  );
}

interface RippleState {
  /** Seconds since the ripple started, or -1 when idle. */
  t: number;
  color: THREE.Color;
}

const RIPPLE_COLOR = {
  growth: new THREE.Color("#b9f28c"),
  fruit: new THREE.Color("#ffc27a"),
  signal: new THREE.Color("#bfe4ff"),
};
const RIPPLE_SECONDS = 2.4;

/**
 * Two thin rings that travel outward from the trunk and fade, so adding
 * activity to an account is answered where the account lives.
 */
function GroundRipple({ model, state }: { model: AccountTreeModel; state: RefObject<RippleState> }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uT: { value: 0 }, uColor: { value: new THREE.Color() } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uT; uniform vec3 uColor; varying vec2 vUv;
        float ring(float d, float p){
          float r = 0.12 + 0.88 * (1.0 - pow(1.0 - p, 2.2));
          float w = 0.018 + 0.05 * p;
          return smoothstep(w, 0.0, abs(d - r)) * (1.0 - p) * step(0.0, p);
        }
        void main(){
          float d = length(vUv - 0.5) * 2.0;
          float a = ring(d, uT) + 0.6 * ring(d, (uT - 0.18) / 0.82);
          a *= smoothstep(1.0, 0.92, d);
          gl_FragColor = vec4(uColor, a * 0.55);
        }`,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    const s = state.current;
    const m = mesh.current;
    if (!m) return;
    if (s.t < 0) {
      m.visible = false;
      return;
    }
    s.t += Math.min(dt, 0.1);
    const p = s.t / RIPPLE_SECONDS;
    if (p >= 1) {
      s.t = -1;
      m.visible = false;
      return;
    }
    m.visible = true;
    material.uniforms.uT.value = p;
    (material.uniforms.uColor.value as THREE.Color).copy(s.color);
  });
  const r = model.shape.trunkRadius * 16;
  return (
    <mesh
      ref={mesh}
      visible={false}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.3, 0]}
      material={material}
      renderOrder={2}
      raycast={() => undefined}
    >
      <planeGeometry args={[r * 2, r * 2]} />
    </mesh>
  );
}

interface TreeLabelEntry {
  el: HTMLElement;
  anchor: THREE.Vector3;
  w: number;
  h: number;
  id: string;
}

const treeLabels = new Set<TreeLabelEntry>();

/** Project the same anchors as Drei Html. Read layout in one batch, then write. */
function LabelDeclutter() {
  const frame = useRef(0);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    if (frame.current++ % 4 !== 0 || !treeLabels.size) return;
    const { hoveredAccountId, activeAccountId } = useTerritoryStore.getState();
    const { railHover, lit } = useUiStore.getState();
    const selected = railHover ?? hoveredAccountId ?? activeAccountId;
    const taken: LabelBox[] = [];
    document.querySelectorAll<HTMLElement>(".glass-morph, .day-pill").forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.width && b.height) taken.push({ x:b.left+b.width/2, y:b.top+b.height/2, w:b.width, h:b.height });
    });
    const items = [...treeLabels].map(l => {
      l.w = l.el.offsetWidth;
      l.h = l.el.offsetHeight;
      v.copy(l.anchor).project(camera);
      const priority = l.id === selected || document.activeElement === l.el;
      return { l, x:(v.x+1)*size.width/2, y:(1-v.y)*size.height/2, priority,
        rank: priority ? 0 : lit?.includes(l.id) ? 1 : 2, d:camera.position.distanceToSquared(l.anchor),
        on: v.z >= -1 && v.z <= 1 && l.w > 0 && l.el.style.opacity !== "0" };
    });
    items.sort((a,b) => a.rank-b.rank || a.d-b.d);
    for (const {l, x, y, priority, on} of items) {
      const box = on && placeName({x,y,w:l.w,h:l.h},size.width,size.height,taken,priority);
      const visibility = box ? "" : "hidden";
      if (l.el.style.visibility !== visibility) l.el.style.visibility = visibility;
      if (!box) continue;
      taken.push(box);
      const translate = `${Math.round(box.x-x)}px ${Math.round(box.y-y)}px`;
      if (l.el.style.translate !== translate) l.el.style.translate = translate;
    }
  });
  return null;
}

function TreeLabel({
  view,
  model,
  hovered,
  quiet,
}: {
  view: AccountView;
  model: AccountTreeModel;
  hovered: boolean;
  quiet: boolean;
}) {
  const enterAccount = useTerritoryStore((s) => s.enterAccount);
  const setHovered = useTerritoryStore((s) => s.setHovered);
  const introDone = useTerritoryStore((s) => s.introDone);
  const gate = useDemoGate();
  const band = view.health.band;
  const labelRef = useRef<HTMLButtonElement | null>(null);
  const base = useMemo(() => accountPosition(view.account.id), [view.account.id]);
  // Join the declutter pass (see <LabelDeclutter/>). drei mounts the label in
  // its own root a tick later, so this is a callback ref, not an effect.
  const entry = useRef<TreeLabelEntry | null>(null);
  const anchorY = model.shape.crownTop + 3;
  const setLabel = useCallback(
    (el: HTMLButtonElement | null) => {
      labelRef.current = el;
      if (entry.current) treeLabels.delete(entry.current);
      entry.current = el ? { el, anchor: base.clone().add(new THREE.Vector3(0, anchorY, 0)), w: 0, h: 0, id: view.account.id } : null;
      if (entry.current) treeLabels.add(entry.current);
    },
    [base, anchorY, view.account.id],
  );
  // On foot, far labels would crowd the horizon: show the giants nearby and
  // the one under the crosshair.
  useFrame(({ camera }) => {
    const el = labelRef.current;
    if (!el) return;
    const ex = useExploreStore.getState();
    const { demo } = useTerritoryStore.getState();
    // While the falcon leads, names appear only where they are the point.
    if (useGuideStore.getState().stage || (demo.active && !MOVIE_SCENES[demo.step]?.treeLabels)) {
      if (el.style.opacity !== "0") el.style.opacity = "0";
      return;
    }
    const show = !ex.active || ex.aimAccountId === view.account.id || camera.position.distanceTo(base) < 420;
    const o = show ? "" : "0";
    if (el.style.opacity !== o) el.style.opacity = o;
  });
  return (
    <Html
      position={[0, model.shape.crownTop + 3, 0]}
      center
      zIndexRange={[20, 0]}
      style={{ pointerEvents: introDone && !gate.locked ? "auto" : "none" }}
    >
      <button
        ref={setLabel}
        title={view.account.name}
        type="button"
        className={`tree-label ${hovered ? "is-hovered" : ""} ${quiet ? "is-quiet" : ""} ${introDone ? "is-in" : ""}`}
        onClick={() => {
          // While exploring, the crosshair picks accounts (see ExploreController).
          if (!useExploreStore.getState().active) gate.pass(() => enterAccount(view.account.id));
        }}
        onPointerEnter={() => setHovered(view.account.id)}
        onPointerLeave={() => setHovered(null)}
      >
        <span className="tree-label__row">
          <span className="tree-label__dot" style={{ background: HEALTH_HEX[band] }} aria-hidden />
          <span className="tree-label__name">{view.account.name}</span>
        </span>
        <span className="tree-label__meta">
          {HEALTH_LABEL[band]} · {view.pipeline.open > 0 ? `${formatDeal(view.pipeline.open)} pipeline` : "No pipeline"}
        </span>
      </button>
    </Html>
  );
}

/** Business-unit names at the limb tips of the active tree. */
function LimbLabels({ view, model }: { view: AccountView; model: AccountTreeModel }) {
  const focusBusinessUnitId = useTerritoryStore((s) => s.focusBusinessUnitId);
  const focusBusinessUnit = useTerritoryStore((s) => s.focusBusinessUnit);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const gate = useDemoGate();
  // The demo film names the limbs only in the scenes that are about them.
  const offscreen = useTerritoryStore((s) => s.demo.active && !MOVIE_SCENES[s.demo.step]?.limbLabels);
  const leading = useGuideStore((s) => s.stage !== null);
  if (isCompact || offscreen || leading) return null;
  return (
    <>
      {view.units.map((u, i) => {
        const frame = model.shape.limbs[i];
        if (!frame) return null;
        const focused = focusBusinessUnitId === u.unit.id;
        const quiet = focusBusinessUnitId !== null && !focused;
        const p = frame.tip.clone().add(frame.outward.clone().multiplyScalar(4)).add(new THREE.Vector3(0, 2, 0));
        return (
          <Html
            key={u.unit.id}
            position={p}
            center
            zIndexRange={[20, 0]}
            style={{ opacity: quiet ? 0.35 : 1, transition: "opacity 300ms ease", pointerEvents: gate.locked ? "none" : undefined }}
          >
            <button
              type="button"
              className={`limb-label ${focused ? "is-focused" : ""} ${u.unit.status === "dormant" ? "is-dormant" : ""}`}
              onClick={() => focusBusinessUnit(focused ? null : u.unit.id)}
            >
              <span
                className="dot"
                style={{
                  width: 6,
                  height: 6,
                  background: u.unit.status === "dormant" ? "#8b8378" : u.unit.status === "reactivating" ? "#b5dc6e" : "#9fcf6e",
                }}
                aria-hidden
              />
              {u.unit.shortName ?? u.unit.name}
              {u.unit.status === "dormant" && <span className="text-paper-40">· dormant</span>}
            </button>
          </Html>
        );
      })}
    </>
  );
}

export function Forest() {
  const biome = useBiomeStore((s) => s.biome);
  const views = useAccountViews();
  const profileId = useTerritoryStore((s) => s.profile.id);
  const accounts = useTerritoryStore((s) => s.accounts);
  // A new seller grows a new forest: free the old trees once they are gone.
  useEffect(() => pruneAccountTrees(accounts.map((a) => a.id)), [accounts]);
  return (
    <group key={`${profileId}:${biome}`}>
      <LabelDeclutter />
      {views.map((v) => (
        <ForestTree key={v.account.id} view={v} />
      ))}
    </group>
  );
}
