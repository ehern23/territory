"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import CameraControlsImpl from "camera-controls";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useExploreStore } from "@/store/useExploreStore";
import { useUiStore } from "@/store/useUiStore";
import { useGuideStore } from "@/store/useGuideStore";
import { WORLD_CENTER, accountApproachAzimuth, accountIds, accountPosition, walkHeight as terrainHeight } from "./layout";
import { sky } from "./sky/skyState";
import { getAccountTree } from "./flora/accountTrees";
import { floraDebug } from "./flora/floraMaterials";
import { cameraPose } from "./cameraPose";
import { LAST_SCENE, MOVIE_SCENES, demoPlan } from "@/components/demo/script";
import { mixPose, resolveMovieShot, type MoviePose } from "./movieShots";
import { useSkyStore } from "@/store/useSkyStore";
import { celestial, clockFromDate } from "./sky/celestial";
import { genesis } from "./genesis/genesisState";
import { tickZoom, useZoomStore, zoomClock } from "@/store/useZoomStore";
import { zoomProgress, type ZoomPlan } from "@/domain/zoom";
import { isPortrait, portraitOverview } from "./overviewFrame";
import { zoomPath, type ZoomPath } from "./zoomPath";
import { focus } from "./focus";
import { CAVE_GLIDE_S, lookoutFloor } from "./falcon/lair";
import { genesisPath, type GenesisPath } from "./genesis/genesisCamera";
import { GENESIS_SECONDS } from "./genesis/timeline";

/**
 * Camera direction.
 *
 * Load: the genesis (see three/genesis). The camera follows one path through
 * the whole film, from high over white space down into the first glade, and
 * its last leg is the establishing move: level with the forest canopy,
 * looking at the flagship account so it stands against the sky with the light
 * coming from behind it, then craning up and swinging round until the whole
 * territory and the ranges behind it are in frame.
 * Afterwards every state change (account, business unit, fruit, a minimap
 * jump, back to the territory) is a single flight that eases in and out;
 * touching the controls takes over at once. The camera never dips below
 * the ground, Q and E turn the view, and when idle in the overview it
 * drifts almost imperceptibly so the forest never looks frozen.
 *
 * The demo film has its own channel: each scene is one continuous move
 * (see `MovieMove`), and the state-driven flights stand down while it plays.
 * Start my day borrows the same channel through `useGuideStore`.
 * The unbroken zoom (see `zoomPath`) has the camera to itself while it runs.
 */

const FOV = 38;
/** The hero frame looks slightly up at the flagship, past the usual limit. */
const HERO_POLAR = 1.56;
const MAX_POLAR = 1.5;
/** The film's limit: a little above level. */
const FILM_POLAR = 1.75;
const BOUNDS = new THREE.Box3(new THREE.Vector3(-1500, -60, -1750), new THREE.Vector3(1500, 1600, 1350));

interface Shot {
  target: THREE.Vector3;
  distance: number;
  polar: number;
  azimuth?: number;
  minDistance: number;
  maxDistance: number;
}

function overviewShot(aspect: number): Shot {
  if (isPortrait(aspect)) return { ...portraitOverview(), minDistance: 30, maxDistance: 2600 };
  // On desktop the territory panel sits on the left: push the territory right.
  const shift = -125;
  // Low enough that the giants stand above the canopy with the ranges and a
  // strip of sky behind them, high enough that all eight stay apart.
  return {
    target: new THREE.Vector3(WORLD_CENTER.x + shift, 105, WORLD_CENTER.z - 40),
    distance: aspect < 1.3 ? 1400 : 1290,
    polar: 1.45,
    azimuth: 0.05,
    minDistance: 30,
    maxDistance: 2600,
  };
}

/** Pose along the establishing move, 0 (hero frame) to 1 (overview). */
function introPose(from: Shot, to: Shot, t: number, pos: THREE.Vector3, target: THREE.Vector3) {
  const k = easeInOut(t);
  // The rise leads the pull-back, so the camera clears the canopy first.
  const lift = easeInOut(Math.min(1, t * 1.25));
  target.copy(from.target).lerp(to.target, k);
  const distance = THREE.MathUtils.lerp(from.distance, to.distance, k);
  const polar = THREE.MathUtils.lerp(from.polar, to.polar, lift);
  const azimuth = THREE.MathUtils.lerp(from.azimuth ?? 0, to.azimuth ?? 0, k);
  pos.setFromSphericalCoords(distance, polar, azimuth).add(target);
}

/**
 * The opening frame: level with the treetops, a few hundred metres from the
 * flagship, on the far side of it from the light. The sun (or moon) sits just
 * out of frame behind the tree, so its crown is rim-lit, the haze behind it
 * glows and the shadows run toward the camera. That makes the side to open
 * from depend on the hour; it is also kept within a quarter turn of the
 * overview, and clear of every other giant on the way out.
 */
function heroShot(to: Shot, light: THREE.Vector3): Shot {
  const ids = accountIds();
  const flagship = ids.length ? accountPosition(ids[0]) : new THREE.Vector3(WORLD_CENTER.x, 0, WORLD_CENTER.z);
  const model = ids.length ? getAccountTree(ids[0]) : null;
  const top = model?.shape.crownTop ?? 130;
  const target = new THREE.Vector3(flagship.x, flagship.y + top * 0.6, flagship.z);
  const end = to.azimuth ?? 0;
  // Opposite the light, turned a little so the light itself stays off screen.
  const flat = Math.hypot(light.x, light.z);
  const opposite = flat > 0.2 ? Math.atan2(-light.x, -light.z) : end;
  const giants = ids.slice(1).map((id) => {
    const p = accountPosition(id);
    const m = getAccountTree(id);
    const r = m ? Math.max(m.shape.crownRadii.x, m.shape.crownRadii.z) : 60;
    return { x: p.x, z: p.z, r: r + 30, top: p.y + (m?.shape.crownTop ?? 130) + 15 };
  });
  const pos = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();
  const clear = (shot: Shot) => {
    for (let i = 0; i <= 48; i++) {
      introPose(shot, to, i / 48, pos, tmpTarget);
      if (pos.y < terrainHeight(pos.x, pos.z) + 62 && i < 12) return false;
      for (const g of giants) if (pos.y < g.top && Math.hypot(pos.x - g.x, pos.z - g.z) < g.r) return false;
    }
    return true;
  };
  let best: Shot | null = null;
  let bestScore = Infinity;
  for (let a = end - 1.3; a <= end + 1.3001; a += 0.05) {
    for (const lean of [0.5, -0.5]) {
      let d = a - (opposite + lean);
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const score = Math.abs(d);
      if (score >= bestScore) continue;
      const shot: Shot = { target, distance: 330, polar: HERO_POLAR, azimuth: a, minDistance: 10, maxDistance: 3000 };
      if (!clear(shot)) continue;
      best = shot;
      bestScore = score;
    }
  }
  return best ?? { target, distance: 330, polar: 1.42, azimuth: end + 0.5, minDistance: 10, maxDistance: 3000 };
}

/**
 * Where the light will be at the visitor's own hour. The genesis builds the
 * world under a late-morning sky and turns to the real hour as it goes, so
 * the live sky is not yet the one the hero frame will be seen under.
 */
function ownLight(): THREE.Vector3 {
  const { timeMode, manualHours } = useSkyStore.getState();
  if (genesis.mode !== "full" || timeMode === "timelapse") return sky.lightDir;
  const now = new Date();
  const hours = timeMode === "manual" ? manualHours : now.getHours() + now.getMinutes() / 60;
  const cel = celestial(clockFromDate(now, hours));
  if (cel.sunElevation > -0.03) return cel.sun.clone();
  return cel.moonElevation > 0.02 ? cel.moon.clone() : new THREE.Vector3(0.25, 0.9, 0.35).normalize();
}

/** Smootherstep: no velocity or acceleration step at either end. */
function easeInOut(t: number) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function CameraDirector() {
  const controlsRef = useRef<CameraControlsImpl>(null);
  const { size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const mode = useTerritoryStore((s) => s.mode);
  const activeAccountId = useTerritoryStore((s) => s.activeAccountId);
  const focusBusinessUnitId = useTerritoryStore((s) => s.focusBusinessUnitId);
  const selectedOpportunityId = useTerritoryStore((s) => s.selectedOpportunityId);
  const cameraNonce = useTerritoryStore((s) => s.cameraNonce);
  const flyTarget = useTerritoryStore((s) => s.flyTarget);
  const reducedMotion = useTerritoryStore((s) => s.reducedMotion);
  const introDone = useTerritoryStore((s) => s.introDone);
  const setIntroDone = useTerritoryStore((s) => s.setIntroDone);
  const demoActive = useTerritoryStore((s) => s.demo.active);
  const demoStep = useTerritoryStore((s) => s.demo.step);
  const demoPaused = useTerritoryStore((s) => s.demoPaused);
  const guideShot = useGuideStore((s) => s.shot);
  const zoomPlan = useZoomStore((s) => s.plan);
  // The same lookout sees the forest regrow. Changing sellers must never
  // rewind the camera to its starting point out over the valley.
  const lookout = guideShot?.move.from.on === "lookout" && guideShot.move.to.on === "lookout";
  const accounts = useTerritoryStore((s) => lookout ? null : s.accounts);
  const lastLookout = useRef<typeof guideShot>(null);
  const wordsTop = useGuideStore((s) =>
    lookout && size.width < 940 && size.height > 500 && s.captionTop !== undefined
      ? Math.min(0.36, s.captionTop)
      : undefined,
  );

  const movie = useRef<MovieMove | null>(null);
  const intro = useRef<{ path: GenesisPath | null; to: Shot } | null>(null);
  const flight = useRef<Flight | null>(null);
  /** The viewer took the camera out of the tour's hands: leave it where they have it. */
  const takenOver = useRef(false);
  const zoom = useRef<ZoomMove | null>(null);
  const lastInput = useRef(performance.now());
  const keys = useRef(new Set<string>());

  // Controls configuration.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    // Your hand moves the camera at once, with only a whisper of easing; the
    // long cinematic glide is kept for flights the app makes itself.
    c.smoothTime = USER_SMOOTH;
    c.draggingSmoothTime = 0.045;
    c.dollySpeed = 0.7;
    c.dollyToCursor = true;
    c.azimuthRotateSpeed = 0.55;
    c.polarRotateSpeed = 0.5;
    c.truckSpeed = 1.6;
    c.minPolarAngle = 0.25;
    c.maxPolarAngle = MAX_POLAR;
    c.mouseButtons.right = CameraControlsImpl.ACTION.TRUCK;
    c.touches.two = CameraControlsImpl.ACTION.TOUCH_DOLLY_TRUCK;
    c.setBoundary(BOUNDS);
    c.boundaryEnclosesCamera = false;
    const mark = () => {
      lastInput.current = performance.now();
      c.smoothTime = USER_SMOOTH;
      // The hand always wins: a flight in progress stops where it is.
      const f = flight.current;
      if (f) {
        flight.current = null;
        c.minDistance = f.to.minDistance;
        c.maxDistance = f.to.maxDistance;
      }
      // A hand on the forest holds the film where it is; its last scene,
      // which has no clock, simply lets go.
      const st = useTerritoryStore.getState();
      if (movie.current && st.demo.active) {
        // The last scene is already the viewer's own forest: a hand on it takes over, then and there.
        if (st.demo.step >= LAST_SCENE) {
          releaseMovie(c, movie);
          takenOver.current = true;
          st.exitDemo();
        } else if (!st.demoPaused) st.setDemoPaused(true);
      } else if (movie.current) releaseMovie(c, movie);
    };
    c.addEventListener("controlstart", mark);
    return () => c.removeEventListener("controlstart", mark);
  }, []);

  // Keyboard panning: WASD (arrows stay with the guided demo).
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      // W A S D step into explore mode (see ExploreController); Q / E turn the overview.
      if (["q", "e"].includes(k)) keys.current.add(k);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Establishing shot.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const to = overviewShot(aspect);
    if (introDone || genesis.mode === "off" || genesis.mode === "calm") {
      applyShot(c, to, false, true);
      // Reduced motion holds the overview while the greeting reads; the genesis director ends it.
      if (!introDone && genesis.mode === "off") setIntroDone();
      return;
    }
    // The path runs through the hero frame, which depends on where the light
    // will be: it is laid out on the first frame of the move.
    applyShot(c, to, false, true);
    intro.current = { path: null, to };
    // The film goes closer and farther than the overview's own limits.
    c.minDistance = 1;
    c.maxDistance = 9000;
    c.maxPolarAngle = HERO_POLAR + 0.02;
    c.enabled = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tmp = useRef({ target: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), lean: new THREE.Vector3(), want: new THREE.Vector3() });
  const leanRef = useRef({ x: 0, y: 0, applied: false });

  useFrame(({ camera }, rawDt) => {
    const c = controlsRef.current;
    if (!c) return;
    // In explore mode the explorer drives the camera.
    if (useExploreStore.getState().active) return;
    const dt = Math.min(rawDt, 0.05);
    c.getTarget(tmp.current.target);
    cameraPose.x = camera.position.x;
    cameraPose.z = camera.position.z;
    cameraPose.targetX = tmp.current.target.x;
    cameraPose.targetZ = tmp.current.target.z;
    cameraPose.yaw = Math.atan2(tmp.current.target.x - camera.position.x, tmp.current.target.z - camera.position.z);
    const run = intro.current;
    if (run) {
      if (!run.path) {
        const ids = accountIds();
        const hero = heroShot(run.to, ownLight());
        run.path = genesisPath({
          overview: { ...run.to, azimuth: run.to.azimuth ?? 0 },
          hero: { ...hero, azimuth: hero.azimuth ?? 0 },
          flagship: ids.length ? accountPosition(ids[0]) : new THREE.Vector3(WORLD_CENTER.x, 0, WORLD_CENTER.z),
        });
      }
      const t = tmp.current;
      const over = !genesis.running || genesis.t >= GENESIS_SECONDS;
      // A skip plays the rest of the film fast; the camera leaves the path where it is and flies home (below).
      if (!over && useTerritoryStore.getState().introDone) return;
      run.path.sample(genesis.t, t.fwd, t.target);
      void c.setLookAt(t.fwd.x, t.fwd.y, t.fwd.z, t.target.x, t.target.y, t.target.z, false);
      if (over) {
        // The film is over (its director marks the intro done): hand the camera back where it rests.
        intro.current = null;
        c.enabled = true;
        c.maxPolarAngle = MAX_POLAR;
        applyShot(c, run.to, false, true);
      }
      return;
    }

    // The unbroken zoom: one path, from wherever the camera was, at whatever pace the viewer sets.
    const z = zoom.current;
    if (z) {
      const step = Math.min(rawDt, 0.25);
      if (!z.path) {
        z.path = zoomPath(z.plan, aspect, isCompact);
        if (!z.path) return;
        focus.on = z.path.fruit;
        focus.depth = z.path.reach * 2;
        z.here.azimuth = nearestTurn(z.path.stops[0].azimuth, z.here.azimuth);
      }
      // The clock waits for the camera to join the path.
      z.blend = reducedMotion || floraDebug.settle ? 1 : Math.min(1, z.blend + step / 1.8);
      if (z.blend >= 0.7) tickZoom(step);
      z.path.sample(zoomProgress(zoomClock.t), z.along);
      mixPose(z.here, z.along, easeInOut(z.blend), z.pose);
      const t = tmp.current;
      t.fwd.setFromSphericalCoords(z.pose.distance, z.pose.polar, z.pose.azimuth).add(z.pose.target);
      const floor = terrainHeight(t.fwd.x, t.fwd.z) + 6;
      if (t.fwd.y < floor) t.fwd.y = floor;
      void c.setLookAt(t.fwd.x, t.fwd.y, t.fwd.z, z.pose.target.x, z.pose.target.y, z.pose.target.z, false);
      // How much of the forest one pixel covers, at the distance being looked at.
      zoomClock.metresPerPixel = (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * z.pose.distance) / Math.max(1, size.height);
      return;
    }

    // Where a move asked the camera to be this frame: the camera itself only gets there when the controls next update.
    let asked = false;
    // The demo film: one move per scene, held while the film is paused.
    const m = movie.current;
    if (m && (demoActive ? !demoPaused : guideShot)) {
      // Follows the film's clock rather than the frame rate, so a slow device stays in step.
      const step = Math.min(rawDt, 0.25);
      m.t = Math.min(m.seconds, m.t + step);
      m.blend = Math.min(1, m.blend + step / m.blendSeconds);
      // The move runs the length of the scene and settles as the scene ends.
      mixPose(m.from, m.to, Math.sin((m.t / m.seconds) * (Math.PI / 2)), m.along);
      // Its first moments are blended in from wherever the camera was.
      mixPose(m.here, m.along, easeInOut(m.blend), m.pose);
      // Between two trees it goes over the crowns, not through them.
      if (m.arc) m.pose.polar -= m.arc * Math.sin(Math.PI * easeInOut(m.blend));
      const t = tmp.current;
      t.fwd.setFromSphericalCoords(m.pose.distance, m.pose.polar, m.pose.azimuth).add(m.pose.target);
      void c.setLookAt(t.fwd.x, t.fwd.y, t.fwd.z, m.pose.target.x, m.pose.target.y, m.pose.target.z, false);
      t.want.copy(t.fwd);
      asked = true;
      if (m.release && m.t >= m.seconds && m.blend >= 1) {
        releaseMovie(c, movie);
        // The forest keeps turning slowly under the last caption.
        lastInput.current = performance.now() - 14000;
      }
    }

    const f = flight.current;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.duration);
      const k = easeInOut(f.t);
      const t = tmp.current;
      t.target.copy(f.from.target).lerp(f.to.target, k);
      // Distance moves in octaves, so a long zoom keeps an even pace.
      const distance = Math.exp(THREE.MathUtils.lerp(Math.log(f.from.distance), Math.log(f.to.distance), k));
      // Arch clear of the intervening canopy, landing with zero velocity.
      const lift = THREE.MathUtils.smoothstep(f.from.target.distanceTo(f.to.target), 75, 420);
      const polar = Math.max(0.04, THREE.MathUtils.lerp(f.from.polar, f.to.polar, k) - 0.17 * lift * Math.sin(k * Math.PI));
      const azimuth = THREE.MathUtils.lerp(f.from.azimuth ?? 0, f.to.azimuth ?? 0, k);
      t.fwd.setFromSphericalCoords(distance, polar, azimuth).add(t.target);
      void c.setLookAt(t.fwd.x, t.fwd.y, t.fwd.z, t.target.x, t.target.y, t.target.z, false);
      t.want.copy(t.fwd);
      asked = true;
      if (f.t >= 1) {
        flight.current = null;
        c.minDistance = f.to.minDistance;
        c.maxDistance = f.to.maxDistance;
      }
    }

    // Q / E turn the overview.
    if (keys.current.size > 0 && mode === "forest" && !demoActive) {
      const t = tmp.current;
      c.getTarget(t.target);
      camera.getWorldDirection(t.fwd);
      t.fwd.y = 0;
      t.fwd.normalize();
      t.right.set(-t.fwd.z, 0, t.fwd.x);
      const speed = Math.max(60, c.distance * 0.55) * dt;
      const k = keys.current;
      const mx = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0);
      const mz = (k.has("w") ? 1 : 0) - (k.has("s") ? 1 : 0);
      t.target.addScaledVector(t.right, mx * speed).addScaledVector(t.fwd, mz * speed);
      t.target.clamp(BOUNDS.min, BOUNDS.max);
      void c.moveTo(t.target.x, t.target.y, t.target.z, false);
      if (k.has("q")) c.azimuthAngle -= dt * 0.8;
      if (k.has("e")) c.azimuthAngle += dt * 0.8;
      lastInput.current = performance.now();
    }

    // Never below the ground, nor nose-to-rock against a slope: clear the
    // highest ground in a small ring around the camera. (Judged where a move
    // has just sent it, not where it was: otherwise a move that dips once
    // would be held there for good.)
    const at = asked ? tmp.current.want : camera.position;
    const cx = at.x;
    const cz = at.z;
    // In and just out from the messenger's cave, its own floor is the ground: the camera is meant to be close to the rock there.
    const cave = lookoutFloor(cx, cz);
    let ground = cave ?? terrainHeight(cx, cz);
    if (cave === null) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ground = Math.max(ground, terrainHeight(cx + Math.cos(a) * 28, cz + Math.sin(a) * 28) - 6);
      }
      ground += 6;
    }
    if (at.y < ground) {
      c.getTarget(tmp.current.target);
      void c.setLookAt(cx, ground, cz, tmp.current.target.x, tmp.current.target.y, tmp.current.target.z, false);
    }

    // Pointing at a logo in the rail leans the view a little toward its tree, and back when the pointer moves on.
    {
      const id = useUiStore.getState().railHover;
      let tx = 0;
      let ty = 0;
      if (id && mode === "forest" && !demoActive && !flight.current && !intro.current && !reducedMotion) {
        const p = accountPosition(id);
        const v = tmp.current.lean.set(p.x, p.y + 40, p.z).project(camera);
        if (v.z < 1) {
          const d = c.distance;
          tx = THREE.MathUtils.clamp(v.x, -1, 1) * d * 0.045;
          ty = THREE.MathUtils.clamp(v.y, -1, 1) * d * 0.025;
        }
      }
      const k = 1 - Math.exp(-dt * 2.2);
      const l = leanRef.current;
      l.x += (tx - l.x) * k;
      l.y += (ty - l.y) * k;
      if (Math.abs(l.x) < 0.01 && Math.abs(l.y) < 0.01 && tx === 0 && ty === 0) {
        if (l.applied) {
          l.x = l.y = 0;
          l.applied = false;
          void c.setFocalOffset(0, 0, 0, false);
        }
      } else {
        l.applied = true;
        void c.setFocalOffset(l.x, l.y, 0, false);
      }
    }

    // Idle drift in the overview.
    if (mode === "forest" && !guideShot && !reducedMotion && performance.now() - lastInput.current > 14000) {
      c.azimuthAngle += dt * (demoActive ? 0.02 : 0.008);
    }
  });

  // Skip the intro on the first interaction.
  useEffect(() => {
    if (introDone && intro.current) {
      const c = controlsRef.current;
      const to = intro.current.to;
      intro.current = null;
      if (c) {
        c.enabled = true;
        c.maxPolarAngle = MAX_POLAR;
        flight.current = startFlight(c, to);
      }
    }
  }, [introDone]);

  // State-driven shots.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c || intro.current) return;
    // The film directs its own camera (below).
    if (demoActive || guideShot || zoomPlan) return;
    lastInput.current = performance.now();
    if (takenOver.current) {
      takenOver.current = false;
      return;
    }
    const shot = computeShot({ mode, activeAccountId, focusBusinessUnitId, selectedOpportunityId, aspect, isCompact });
    if (reducedMotion || floraDebug.settle) {
      flight.current = null;
      applyShot(c, shot, false, true);
    } else flight.current = startFlight(c, shot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeAccountId, focusBusinessUnitId, selectedOpportunityId, cameraNonce, aspect, isCompact, reducedMotion, demoActive, guideShot, zoomPlan]);

  // The unbroken zoom takes the camera, and gives it back where it stands.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c || !zoomPlan) return;
    flight.current = null;
    c.enabled = false;
    c.minDistance = 1;
    c.maxDistance = 9000;
    c.maxPolarAngle = FILM_POLAR;
    zoom.current = { plan: zoomPlan, path: null, here: readPose(c, blankPose()), blend: 0, along: blankPose(), pose: blankPose() };
    return () => {
      zoom.current = null;
      focus.on = null;
      c.enabled = true;
      c.maxPolarAngle = MAX_POLAR;
      lastInput.current = performance.now();
    };
  }, [zoomPlan, aspect, isCompact]);

  // A deal opened from its panel gets the same lens.
  useEffect(() => {
    if (zoomPlan || demoActive || isCompact || !activeAccountId || !selectedOpportunityId) return;
    const hang = getAccountTree(activeAccountId)?.fruitHang[selectedOpportunityId];
    if (!hang) return;
    focus.on = accountPosition(activeAccountId).clone().add(hang).add(new THREE.Vector3(0, -4, 0));
    focus.depth = 14;
    return () => {
      focus.on = null;
    };
  }, [zoomPlan, demoActive, isCompact, activeAccountId, selectedOpportunityId]);

  // The demo film: every scene starts one move.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    if (!demoActive && !guideShot) {
      movie.current = null;
      lastLookout.current = null;
      c.maxPolarAngle = MAX_POLAR;
      return;
    }
    const scene = demoActive ? MOVIE_SCENES[demoStep] : null;
    const ask = scene ? scene.shot(demoPlan()) : guideShot?.move;
    const seconds = scene?.seconds ?? guideShot?.seconds ?? 8;
    const shot = ask && resolveMovieShot(ask, aspect, isCompact, lookout ? wordsTop : undefined);
    if (!shot) return;
    // (Starting the film ends the establishing shot first: see "Skip the intro" above.)
    flight.current = null;
    lastInput.current = performance.now();
    // The film may look level, or up at the messenger from inside its cave.
    c.maxPolarAngle = FILM_POLAR;
    if (reducedMotion || floraDebug.settle) {
      // No travelling: cut to the frame the scene is about.
      movie.current = null;
      applyShot(c, { ...shot.to, minDistance: 14, maxDistance: 2600 }, false, true);
      return;
    }
    // Backwards into the guide's cave: in quickly, then still, whatever the scene's length (see CAVE_GLIDE_S).
    const intoCave = ask.from.on === "lookout" && (ask.from.outside ?? 0) > 0;
    const previous = movie.current;
    const move = startMove(c, shot.from, shot.to, intoCave ? Math.min(seconds, CAVE_GLIDE_S) : seconds, false);
    // The keyboard, an orientation change or a newly wrapped line can
    // recompose this same shot. Keep its playhead and settle from here.
    if (lookout && previous && lastLookout.current === guideShot) {
      move.t = previous.t;
      move.blendSeconds = .36;
      move.arc = 0;
    }
    lastLookout.current = lookout ? guideShot : null;
    movie.current = move;
  }, [demoActive, demoStep, guideShot, aspect, isCompact, reducedMotion, accounts, lookout, wordsTop]);

  // Playing again after a pause: pick the move up from wherever the viewer left the camera.
  useEffect(() => {
    const c = controlsRef.current;
    const m = movie.current;
    // A move that has not started has nothing to resume (this also runs once on load).
    if (!c || !m || demoPaused || m.t === 0) return;
    m.arc = 0;
    readPose(c, m.here);
    m.here.azimuth = m.along.azimuth + Math.atan2(Math.sin(m.here.azimuth - m.along.azimuth), Math.cos(m.here.azimuth - m.along.azimuth));
    m.blend = 0;
  }, [demoPaused]);

  // Minimap jumps: glide to a point of the map, keeping the current heading.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c || !flyTarget || intro.current) return;
    lastInput.current = performance.now();
    const target = new THREE.Vector3(flyTarget.x, terrainHeight(flyTarget.x, flyTarget.z) + 20, flyTarget.z);
    const shot: Shot = { target, distance: 430, polar: 1.15, azimuth: c.azimuthAngle, minDistance: 30, maxDistance: 2600 };
    if (reducedMotion || floraDebug.settle) {
      flight.current = null;
      applyShot(c, shot, false, true);
    } else flight.current = startFlight(c, shot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTarget]);

  return <CameraControls ref={controlsRef} makeDefault />;
}

/** Easing after a drag, scroll or pinch, seconds. */
const USER_SMOOTH = 0.16;

/**
 * One scene of the demo film: a single continuous move from one framing to
 * another that lasts as long as the scene. The camera is blended onto the
 * move from wherever it was, so scenes run into each other without a cut.
 */
interface MovieMove {
  from: MoviePose;
  to: MoviePose;
  /** Where the camera was when the move began (or was resumed). */
  here: MoviePose;
  seconds: number;
  t: number;
  /** 0 → 1 as the camera joins the move. */
  blend: number;
  blendSeconds: number;
  /** How far the camera rises on its way to join, radians. */
  arc: number;
  /** Hand the camera back when the move ends (the film's last scene). */
  release: boolean;
  along: MoviePose;
  pose: MoviePose;
}

/** The unbroken zoom under way. */
interface ZoomMove {
  plan: ZoomPlan;
  /** Null until the tree is ready to be looked at. */
  path: ZoomPath | null;
  here: MoviePose;
  blend: number;
  along: MoviePose;
  pose: MoviePose;
}

const nearestTurn = (to: number, from: number) => to + Math.atan2(Math.sin(from - to), Math.cos(from - to));

const blankPose = (): MoviePose => ({ target: new THREE.Vector3(), distance: 1, polar: 1, azimuth: 0 });

function readPose(c: CameraControlsImpl, out: MoviePose): MoviePose {
  c.getTarget(out.target);
  out.distance = Math.max(1, c.distance);
  out.polar = c.polarAngle;
  out.azimuth = c.azimuthAngle;
  return out;
}

function startMove(c: CameraControlsImpl, from: MoviePose, to: MoviePose, seconds: number, release: boolean): MovieMove {
  const here = readPose(c, blankPose());
  // Turn the short way round to join the move.
  const shift = here.azimuth + Math.atan2(Math.sin(from.azimuth - here.azimuth), Math.cos(from.azimuth - here.azimuth)) - from.azimuth;
  from.azimuth += shift;
  to.azimuth += shift;
  const a = new THREE.Vector3().setFromSphericalCoords(here.distance, here.polar, here.azimuth).add(here.target);
  const b = new THREE.Vector3().setFromSphericalCoords(from.distance, from.polar, from.azimuth).add(from.target);
  const travel = a.distanceTo(b) + here.target.distanceTo(from.target) * 0.5;
  // Free the limits for the film; they come back when it lets go.
  c.minDistance = 1;
  c.maxDistance = 9000;
  c.smoothTime = USER_SMOOTH;
  return {
    from,
    to,
    here,
    seconds,
    t: 0,
    blend: 0,
    blendSeconds: THREE.MathUtils.clamp(1.2 + travel / 700, 1.4, Math.min(3.4, seconds * 0.5)),
    // Only when the subject changes: moving on the same tree needs no detour.
    arc: here.target.distanceTo(from.target) > 160 && here.distance < 700 && from.distance < 700 ? THREE.MathUtils.clamp(travel / 1100, 0.16, 0.42) : 0,
    release,
    along: blankPose(),
    pose: blankPose(),
  };
}

/** The film lets go of the camera: the viewer's limits return. */
function releaseMovie(c: CameraControlsImpl, movie: { current: MovieMove | null }) {
  movie.current = null;
  c.maxPolarAngle = MAX_POLAR;
  c.minDistance = 30;
  c.maxDistance = 2600;
}

interface Flight {
  t: number;
  duration: number;
  from: Shot;
  to: Shot;
}

/**
 * A flight the app makes (to an account, a limb, a fruit, across the map):
 * from wherever the camera is now to the shot, eased at both ends. The
 * controls' own damping only eases out, so a flight used to start at full
 * speed; this one gathers pace, and takes longer the further it has to go.
 */
function startFlight(c: CameraControlsImpl, to: Shot): Flight {
  const from: Shot = {
    target: c.getTarget(new THREE.Vector3()),
    distance: Math.max(1, c.distance),
    polar: c.polarAngle,
    azimuth: c.azimuthAngle,
    minDistance: c.minDistance,
    maxDistance: c.maxDistance,
  };
  // Turn the short way round.
  const wanted = to.azimuth ?? from.azimuth!;
  const turn = Math.atan2(Math.sin(wanted - from.azimuth!), Math.cos(wanted - from.azimuth!));
  const dest: Shot = { ...to, azimuth: from.azimuth! + turn };
  const a = new THREE.Vector3().setFromSphericalCoords(from.distance, from.polar, from.azimuth!).add(from.target);
  const b = new THREE.Vector3().setFromSphericalCoords(dest.distance, dest.polar, dest.azimuth!).add(dest.target);
  const travel = a.distanceTo(b) + from.target.distanceTo(dest.target) * 0.5;
  // Free the limits for the journey; the shot's own apply on arrival.
  c.minDistance = 1;
  c.maxDistance = 9000;
  c.smoothTime = USER_SMOOTH;
  return { t: 0, duration: THREE.MathUtils.clamp(0.95 + travel / 760, 1.05, 2.75), from, to: dest };
}

function applyShot(c: CameraControlsImpl, shot: Shot, animate: boolean, setLimits = false) {
  if (setLimits) {
    c.minDistance = shot.minDistance;
    c.maxDistance = shot.maxDistance;
  }
  const azimuth = shot.azimuth ?? c.azimuthAngle;
  const pos = new THREE.Vector3().setFromSphericalCoords(shot.distance, shot.polar, azimuth).add(shot.target);
  const ground = lookoutFloor(pos.x, pos.z) ?? terrainHeight(pos.x, pos.z) + 6;
  if (pos.y < ground) pos.y = ground;
  void c.setLookAt(pos.x, pos.y, pos.z, shot.target.x, shot.target.y, shot.target.z, animate);
}

interface ShotInput {
  mode: "forest" | "account";
  activeAccountId: string | null;
  focusBusinessUnitId: string | null;
  selectedOpportunityId: string | null;
  aspect: number;
  isCompact: boolean;
}

function computeShot(input: ShotInput): Shot {
  const { aspect, isCompact } = input;
  if (input.mode === "forest" || !input.activeAccountId) return overviewShot(aspect);

  const model = getAccountTree(input.activeAccountId);
  const base = accountPosition(input.activeAccountId);
  if (!model) return overviewShot(aspect);
  const { shape } = model;
  const vHalf = THREE.MathUtils.degToRad(FOV / 2);
  const azimuth = accountApproachAzimuth(input.activeAccountId);

  const crownH = shape.crownTop;
  const fitH = (crownH * 0.6) / Math.tan(vHalf);
  const width = Math.max(shape.crownRadii.x, shape.crownRadii.z) * 2.2;
  // Desktop: a side panel takes ~420px on the right; frame into the remaining width.
  const usable = isCompact ? 1 : 0.68;
  const fitW = width / 2 / (Math.tan(vHalf) * aspect * usable);
  let distance = Math.max(fitH, fitW) * 1.04;
  const target = base.clone().add(new THREE.Vector3(0, crownH * 0.45, 0));
  if (isCompact) {
    // Bottom sheet covers the lower ~45%: lift the subject and step back.
    distance *= 1.25;
    target.y -= Math.tan(vHalf) * distance * 0.38;
  } else {
    const right = new THREE.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
    target.addScaledVector(right, Math.tan(vHalf) * distance * aspect * 0.3);
  }
  const account: Shot = { target, distance, polar: 1.4, azimuth, minDistance: 14, maxDistance: distance * 2.6 };

  const offsetForPanel = (t: THREE.Vector3, d: number, az: number) => {
    if (isCompact) {
      t.y -= Math.tan(vHalf) * d * 0.38;
      return;
    }
    const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
    t.addScaledVector(right, Math.tan(vHalf) * d * aspect * 0.3);
  };

  if (input.selectedOpportunityId) {
    const hang = model.fruitHang[input.selectedOpportunityId];
    if (hang) {
      const outward = new THREE.Vector3(hang.x, 0, hang.z).normalize();
      const az = THREE.MathUtils.lerp(Math.atan2(outward.x, outward.z), azimuth, 0.35);
      const d = isCompact ? 64 : 52;
      const t = base.clone().add(hang).add(new THREE.Vector3(0, -4, 0));
      offsetForPanel(t, d, az);
      return { ...account, target: t, distance: d, polar: 1.45, azimuth: az };
    }
  }

  if (input.focusBusinessUnitId) {
    const limbIndex = model.limbIds.indexOf(input.focusBusinessUnitId);
    const frame = model.shape.limbs[limbIndex];
    if (frame) {
      const az = Math.atan2(frame.outward.x, frame.outward.z) + 0.75;
      const d = Math.max(frame.length * 2.3, 40) * (isCompact ? 1.25 : 1);
      const t = base.clone().add(frame.centroid);
      offsetForPanel(t, d, az);
      return { ...account, target: t, distance: d, polar: 1.3, azimuth: az };
    }
  }

  return account;
}
