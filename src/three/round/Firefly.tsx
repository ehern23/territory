"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useRoundStore } from "@/store/useRoundStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { ROUND_BEATS, type FlyMood, type FlyTo } from "@/components/round/script";
import { LAKE, accountPosition } from "../layout";
import { getAccountTree } from "../flora/accountTrees";
import { skyUniforms } from "../sky/skyState";

/**
 * Territory's presence in the forest: one firefly. It leads the way to the
 * tree that needs the seller, circles it while there is work to do, hangs
 * still while it waits for permission, and rests when there is nothing left.
 *
 * It is drawn at a steady size on screen, so it can be followed from across
 * the valley, and leaves a trail of motes where it has been.
 */

const TRAIL = 46;
/** Seconds between motes. */
const TRAIL_EVERY = 0.035;

const glowVert = /* glsl */ `
  uniform float uSize;
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 2.0;
    vec4 mv = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // A fixed share of the view's height, whatever the distance.
    mv.xy += position.xy * uSize * -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const glowFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLight;
  uniform float uNight;
  varying vec2 vUv;
  void main() {
    float d = length(vUv);
    if (d > 1.0) discard;
    float halo = pow(1.0 - d, 3.2);
    float core = smoothstep(0.115, 0.045, d);
    vec3 col = uColor * halo * 0.85 + vec3(1.0, 0.93, 0.74) * core * 3.0;
    // The night grade drains colour from the whole frame; the guide keeps its gold.
    col *= mix(vec3(1.0), vec3(1.45, 1.1, 0.12), uNight);
    gl_FragColor = vec4(col * uLight * (1.0 - 0.5 * uNight), 1.0);
  }
`;

const moteVert = /* glsl */ `
  attribute float aAge;
  attribute float aSeed;
  uniform float uPx;
  varying float vLife;
  void main() {
    vLife = clamp(1.0 - aAge, 0.0, 1.0);
    vec3 p = position;
    // Motes sink and wander as they fade.
    p.y -= aAge * aAge * 5.0;
    p.x += sin(aSeed * 40.0 + aAge * 4.0) * aAge * 2.4;
    p.z += cos(aSeed * 57.0 + aAge * 3.0) * aAge * 2.4;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uPx * (0.35 + 0.65 * aSeed) * vLife;
    gl_Position = projectionMatrix * mv;
  }
`;
const moteFrag = /* glsl */ `
  uniform vec3 uColor;
  varying float vLife;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    gl_FragColor = vec4(uColor * (1.0 - d) * vLife * 1.5, 1.0);
  }
`;

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const UP = new THREE.Vector3(0, 1, 0);

/** The place a destination names, for this frame's camera. */
function place(to: FlyTo, camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
  if (to.on === "lake") return out.set(LAKE.x, LAKE.level + 9, LAKE.z);
  if (to.on === "valley") return out.set(LAKE.x - 30, LAKE.level + 168, LAKE.z + 120);
  if (to.on === "viewer") {
    // An arm's length away, a little above eye level, on the open side of the frame.
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const aspect = (camera as THREE.PerspectiveCamera).aspect ?? 1;
    return out
      .copy(camera.position)
      .addScaledVector(forward, 60)
      .addScaledVector(right, aspect > 1 ? 11 : 0)
      .addScaledVector(UP, aspect > 1 ? 3.5 : 8);
  }
  const model = getAccountTree(to.accountId);
  out.copy(accountPosition(to.accountId));
  if (!model) return out.setY(out.y + 120);
  if (to.on === "fruit") {
    const hang = model.fruitHang[to.dealId];
    if (hang) return out.add(hang).add(new THREE.Vector3(0, -3, 0));
  }
  const { crownCenter, crownRadii } = model.shape;
  // On the viewer's side of the crown, so the tree is lit rather than hiding its light.
  const side = new THREE.Vector3().subVectors(camera.position, out).setY(0).normalize();
  const r = Math.max(crownRadii.x, crownRadii.z);
  return out.add(crownCenter).addScaledVector(side, r * 1.12).add(new THREE.Vector3(0, -crownRadii.y * 0.35, 0));
}

export function Firefly() {
  const active = useRoundStore((s) => s.active);
  return active ? <Flyer /> : null;
}

function Flyer() {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const reduced = useTerritoryStore((s) => s.reducedMotion);
  const glow = useRef<THREE.Mesh>(null);
  const motes = useRef<THREE.Points>(null);

  const s = useRef({
    started: false,
    visit: -1,
    pos: new THREE.Vector3(),
    from: new THREE.Vector3(),
    to: new THREE.Vector3(),
    bend: new THREE.Vector3(),
    t: 1,
    seconds: 1,
    clock: 0,
    spin: 0,
    mood: "lead" as FlyMood,
    light: 0,
    carrying: 0,
    drop: 0,
    head: 0,
  });

  const { glowGeometry, glowMaterial, moteGeometry, moteMaterial } = useMemo(() => {
    const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
    const color = new THREE.Color("#ffc65c");
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAge", new THREE.BufferAttribute(new Float32Array(TRAIL).fill(1), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: TRAIL }, (_, i) => ((i * 0.618) % 1) * 0.9 + 0.1), 1));
    return {
      glowGeometry: new THREE.PlaneGeometry(1, 1),
      // Never hidden by leaves: losing sight of the guide would lose the thread.
      glowMaterial: new THREE.ShaderMaterial({
        ...additive,
        depthTest: false,
        vertexShader: glowVert,
        fragmentShader: glowFrag,
        uniforms: { uSize: { value: 0.1 }, uColor: { value: color }, uLight: { value: 0 }, uNight: skyUniforms.uNight },
      }),
      moteGeometry: g,
      moteMaterial: new THREE.ShaderMaterial({
        ...additive,
        vertexShader: moteVert,
        fragmentShader: moteFrag,
        uniforms: { uPx: { value: 7 }, uColor: { value: color } },
      }),
    };
  }, []);
  useEffect(
    () => () => {
      for (const d of [glowGeometry, glowMaterial, moteGeometry, moteMaterial]) d.dispose();
    },
    [glowGeometry, glowMaterial, moteGeometry, moteMaterial],
  );

  const tmp = useMemo(() => ({ aim: new THREE.Vector3(), off: new THREE.Vector3(), side: new THREE.Vector3() }), []);

  useFrame(({ camera, gl }, rawDt) => {
    const st = s.current;
    const round = useRoundStore.getState();
    if (!round.plan || !glow.current) return;
    const dt = Math.min(rawDt, 0.1);
    st.clock += dt;
    const beat = ROUND_BEATS[round.beat];
    const { to, mood } = beat.fly(round.plan);
    place(to, camera, tmp.aim);

    if (!st.started) {
      // It rises out of the valley floor as the story opens.
      st.started = true;
      st.pos.copy(tmp.aim).add(new THREE.Vector3(60, -150, 120));
    }
    if (st.visit !== round.visit) {
      st.visit = round.visit;
      const moving = st.pos.distanceTo(tmp.aim) > 6;
      if (moving) {
        st.from.copy(st.pos);
        st.t = 0;
        const far = st.from.distanceTo(tmp.aim);
        st.seconds = reduced ? 0.01 : THREE.MathUtils.clamp(0.9 + far / 260, 1.3, 3.4);
        // Never a straight line: up and off to one side, then down to it.
        tmp.side.subVectors(tmp.aim, st.from).cross(UP).normalize();
        st.bend.copy(st.from).lerp(tmp.aim, 0.5).addScaledVector(tmp.side, far * 0.16 * (round.visit % 2 ? 1 : -1));
        st.bend.y = Math.max(st.from.y, tmp.aim.y) + far * 0.1;
      }
    }
    st.mood = mood;

    if (st.t < 1) {
      st.t = Math.min(1, st.t + dt / st.seconds);
      const k = ease(st.t);
      const a = (1 - k) * (1 - k);
      const b = 2 * (1 - k) * k;
      const c = k * k;
      st.pos.set(
        st.from.x * a + st.bend.x * b + tmp.aim.x * c,
        st.from.y * a + st.bend.y * b + tmp.aim.y * c,
        st.from.z * a + st.bend.z * b + tmp.aim.z * c,
      );
    } else {
      // Arrived: hover, or circle the tree it is working on.
      if (mood === "work" && to.on === "tree" && !reduced) {
        const model = getAccountTree(to.accountId);
        if (model) {
          st.spin += dt * 1.5;
          const base = accountPosition(to.accountId);
          const r = Math.max(model.shape.crownRadii.x, model.shape.crownRadii.z) * 1.08;
          const rise = 0.5 - 0.5 * Math.cos(Math.min(Math.PI, st.spin * 0.5));
          const start = Math.atan2(camera.position.x - base.x, camera.position.z - base.z);
          tmp.aim.set(
            base.x + Math.sin(start + st.spin) * r,
            base.y + model.shape.crownCenter.y * (0.75 + 0.5 * rise),
            base.z + Math.cos(start + st.spin) * r,
          );
        }
      } else st.spin = 0;
      const calm = mood === "still" ? 0.25 : mood === "rest" ? 0.6 : 1;
      const t = st.clock;
      const reach = (to.on === "viewer" ? 0.5 : 3.2) * calm;
      if (!reduced) tmp.aim.add(tmp.off.set(Math.sin(t * 0.9) * reach, Math.sin(t * 1.35 + 1) * reach * 0.7, Math.cos(t * 0.7) * reach));
      st.pos.lerp(tmp.aim, 1 - Math.exp(-dt * (mood === "work" ? 4.5 : 3)));
    }

    // Brightness is its body language: a slow breath while it waits for an answer.
    const breath = mood === "still" ? 0.9 + 0.22 * Math.sin(st.clock * 2.1) : mood === "work" ? 1.05 + 0.15 * Math.sin(st.clock * 7) : mood === "rest" ? 0.6 + 0.06 * Math.sin(st.clock * 1.2) : 1;
    // Carrying the fruit's light from the tree to the lake, it swells.
    const carrying = round.harvested && round.booked < round.pace ? 1 : 0;
    st.carrying += (carrying - st.carrying) * (1 - Math.exp(-dt * 3));
    st.light += (breath - st.light) * (1 - Math.exp(-dt * 4));
    const near = to.on === "viewer" ? 1.25 : 1;
    glow.current.position.copy(st.pos);
    glowMaterial.uniforms.uSize.value = (isTouch ? 0.085 : 0.075) * near * (1 + st.carrying * 0.9) * (mood === "rest" ? 0.85 : 1);
    glowMaterial.uniforms.uLight.value = st.light * (1 + st.carrying * 0.4);

    // The trail.
    const points = motes.current;
    if (points) {
      const age = moteGeometry.attributes.aAge as THREE.BufferAttribute;
      const pos = moteGeometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL; i++) age.setX(i, Math.min(1, age.getX(i) + dt / (TRAIL * TRAIL_EVERY)));
      st.drop -= dt;
      if (st.drop <= 0 && !reduced) {
        st.drop = TRAIL_EVERY;
        pos.setXYZ(st.head, st.pos.x, st.pos.y, st.pos.z);
        age.setX(st.head, 0);
        st.head = (st.head + 1) % TRAIL;
      }
      age.needsUpdate = true;
      pos.needsUpdate = true;
      moteMaterial.uniforms.uPx.value = gl.getPixelRatio() * (6 + st.carrying * 6);
    }
  });

  return (
    <>
      <points ref={motes} geometry={moteGeometry} material={moteMaterial} frustumCulled={false} renderOrder={8} raycast={() => undefined} />
      <mesh ref={glow} geometry={glowGeometry} material={glowMaterial} frustumCulled={false} renderOrder={9} raycast={() => undefined} />
    </>
  );
}
