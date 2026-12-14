"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { playWingbeat } from "@/audio/sound";
import { createRng } from "@/lib/random";
import { useFalconStore, type Perch, type Prey } from "@/store/useFalconStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { accountPosition, terrainHeight } from "../layout";
import { getAccountTree } from "../flora/accountTrees";
import { FalconModel } from "./FalconModel";
import { QuetzalModel } from "./QuetzalModel";
import { MedusaModel } from "./MedusaModel";
import {useBiomeStore} from "@/store/useBiomeStore";
import {tidal} from "../biomes/level";
import {CoastalPerch} from "./CoastalPerch";
import { guideFor, HABITS, type GuideBody, type GuideKind } from "./body";
import { letterMesh, preyMesh, splashMesh } from "./props";
import { glidePose, mixPose, restPose, wingbeat } from "./pose";
import { besideTree, roost, soarCircle, standFor, windAt, type Stand } from "./perches";
import { lairSite, lookout } from "./lair";
import { Routine } from "./Routine";
import { Lair } from "./Lair3D";

/**
 * Territory's messenger, in the forest. It flies the one flight the story (or
 * its own routine) has asked for: springs off its perch, works hard to climb,
 * glides when it can, throws its wings up and its feet forward to stop, and
 * folds.
 *
 * It has one true size, in proportion with the animals around it, so far away
 * it is small and may be lost among the leaves. It never comes to the viewer:
 * to talk, the viewer is brought to it, at its lookout on the cliff.
 */

const LANDING = 1.15;
const LAUNCH = 0.2;

const UP = new THREE.Vector3(0, 1, 0);
const FWD = new THREE.Vector3(0, 0, 1);
const { smoothstep, clamp, lerp } = THREE.MathUtils;

type Doing = "hidden" | "flying" | "standing" | "soaring";

const damp = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

const build: Record<GuideKind, () => GuideBody> = {
  falcon: () => new FalconModel(),
  quetzal: () => new QuetzalModel(),
  medusa: () => new MedusaModel(),
};

export function Messenger() {
  const fauna = useWildlifeStore((s) => s.fauna);
  const biome=useBiomeStore(s=>s.biome);
  const kind = guideFor(biome,fauna);
  const contact = useMemo(() => new THREE.Vector4(), [kind]);
  return (
    <>
      <Guide key={biome+kind} kind={kind} contact={contact} />
      <Routine key={biome+kind+"-day"} kind={kind} />
      {biome==="mangrove"?<CoastalPerch/>:!tidal(biome)&&<Lair nest={kind === "quetzal"} contact={contact} />}
    </>
  );
}

function Guide({ kind, contact }: { kind: GuideKind; contact: THREE.Vector4 }) {
  const habit = HABITS[kind];
  const body = useMemo(() => build[kind](), [kind]);
  const props = useMemo(() => ({ letter: letterMesh(), splash: splashMesh() }), []);
  useEffect(() => {
    body.grip.add(props.letter);
    body.root.userData.guide = true;
    return () => {
      body.dispose();
      props.splash.geometry.dispose();
      (props.splash.material as THREE.Material).dispose();
    };
  }, [body, props]);

  const s = useRef({
    trip: -1,
    doing: "hidden" as Doing,
    to: { at: "away" } as Perch,
    /** Standing on wood or stone: worked out once per flight. */
    stand: null as Stand | null,
    /** A fixed place in the air or on the ground. */
    fixed: null as THREE.Vector3 | null,
    /** The circle it keeps to: round the valley, or round one tree. */
    ring: null as string | null,
    from: new THREE.Vector3(),
    fromHeading: new THREE.Vector3(0, 0, 1),
    pos: new THREE.Vector3(0, -500, 0),
    last: new THREE.Vector3(),
    heading: new THREE.Vector3(0, 0, 1),
    bank: 0,
    speed: 0,
    t: 0,
    seconds: 1,
    /** Took off from the air: no crouch and spring first. */
    airborne: false,
    /** On the way down to something, then up again with it. */
    dive: null as "down" | "up" | null,
    beat: 0,
    power: 0,
    since: 0,
    clock: 0,
    angle: 0,
    carrying: false,
    /** This flight brings the letter to show: it keeps hold of it on arrival unless it is delivering it. */
    showing: false,
    caught: 0,
    prey: null as THREE.Object3D | null,
    eyes: "viewer" as "viewer" | "forest" | "asleep",
    look: new THREE.Quaternion(),
    lookFor: 0,
    glance: new THREE.Vector3(),
    splash: 9,
  });
  const tmp = useMemo(
    () => ({
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      c: new THREE.Vector3(),
      aim: new THREE.Vector3(),
      eye: new THREE.Vector3(),
      right: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      wind: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      e: new THREE.Euler(0, 0, 0, "YXZ"),
      m: new THREE.Matrix4(),
      beat: glidePose(),
      glide: glidePose(),
      rest: restPose(),
      stop: { ...glidePose(), flap: 0.62, hand: 0.1, twist: 0.45, load: 1, tail: 1, tailPitch: 0.5, stand: 1, reach: 1 },
    }),
    [],
  );
  const rng = useMemo(() => createRng(7), []);

  // After the camera has moved, so its eyes follow the viewer's.
  useFrame(({ camera }, rawDt) => {
    const st = s.current;
    const v = tmp;
    const dt = Math.min(rawDt, 0.1);
    const { flight, trip } = useFalconStore.getState();
    const { reducedMotion } = useTerritoryStore.getState();
    st.clock += dt;
    contact.z = 0;
    const scale = habit.wild;

    // The viewer's frame, level with the horizon.
    v.eye.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(v.ahead);
    v.ahead.y = 0;
    if (v.ahead.lengthSq() < 1e-4) v.ahead.set(0, 0, -1);
    v.ahead.normalize();
    v.right.set(-v.ahead.z, 0, v.ahead.x);

    const circle = (accountId: string | null) => {
      const c = soarCircle(accountId);
      if (!accountId) c.center.y = habit.ceiling;
      return c;
    };
    /** Where a place is this frame. */
    const locate = (out: THREE.Vector3) => {
      if (st.ring !== null) {
        const { center, radius } = circle(st.ring || null);
        return out.set(center.x + Math.sin(st.angle) * radius, center.y, center.z + Math.cos(st.angle) * radius);
      }
      // A branch moves in the wind, and what stands on it moves with it.
      if (st.stand) return out.copy(st.stand.point).add(reducedMotion ? v.wind.set(0, 0, 0) : windAt(st.stand.point, st.stand.flex, v.wind));
      return out.copy(st.fixed ?? v.eye);
    };
    const arrivesStanding = () => st.stand !== null || (habit.floats && st.ring === null && st.to.at !== "away" && st.to.at !== "strike");

    /** Set off for wherever `st.to` now is. */
    const begin = (seconds: number | null, easy: boolean) => {
      if (st.ring !== null) {
        const { center } = circle(st.ring || null);
        st.angle = Math.atan2(st.pos.x - center.x, st.pos.z - center.z) - 0.7;
      }
      locate(v.aim);
      const far = st.pos.distanceTo(v.aim);
      st.airborne = st.doing !== "standing";
      st.from.copy(st.pos);
      st.fromHeading.copy(st.airborne ? st.heading : v.a.subVectors(v.aim, st.pos).normalize());
      if (st.dive === "down") st.fromHeading.y = Math.max(st.fromHeading.y, -0.1);
      st.seconds = reducedMotion ? 0.01 : (seconds ?? (easy ? clamp(1.5 + far / habit.pace, 3, 30) : clamp(1.9 + far / 190, 2.4, 5.2)));
      st.t = 0;
      st.since = 0;
      st.doing = "flying";
      st.last.copy(st.pos);
    };

    if (st.trip !== trip) {
      st.trip = trip;
      const to = flight.to;
      st.to = to;
      st.eyes = flight.eyes ?? "viewer";
      st.ring = null;
      st.stand = null;
      st.fixed = null;
      st.dive = null;
      if (to.at === "away") {
        // Up and over the far ridge, ahead of the view.
        st.fixed = v.a.copy(v.eye).addScaledVector(v.ahead, 900).addScaledVector(v.right, 260).setY(Math.max(v.eye.y + 220, 480)).clone();
      } else if (to.at === "soar") st.ring = to.accountId ?? "";
      else if (to.at === "strike") {
        st.fixed = new THREE.Vector3(to.x, to.y, to.z);
        st.dive = "down";
      } else if (to.at === "lookout") {
        const place = lookout(kind, habit.wild);
        st.stand = place.stand;
        st.fixed = place.hover;
      } else if (to.at === "home") {
        if (kind === "quetzal") st.stand = lairSite().bed;
        else if (kind === "falcon") st.stand = roost();
        else st.fixed = underCrown();
        if (!st.stand && !st.fixed) st.ring = "";
      } else {
        if (habit.perches) st.stand = standFor(to);
        else if (habit.floats) st.fixed = besideTree(to.accountId, standFor(to)?.point);
        else st.ring = to.accountId;
      }
      if (st.doing === "hidden") {
        if (to.at === "away") return;
        // It comes in out of the light, high over the valley and from one side.
        st.pos.copy(v.eye).addScaledVector(v.ahead, 520).addScaledVector(v.right, -270);
        st.pos.y = Math.max(v.eye.y + 10, 120);
        st.heading.copy(v.right);
      }
      begin(flight.seconds ?? null, flight.easy ?? false);
      if (flight.letter) st.carrying = true;
      st.showing = !!flight.letter && to.at !== "limb";
      if (to.at !== "soar") st.caught = 0;
    }
    if (st.doing === "hidden") {
      body.root.visible = false;
      return;
    }
    body.root.visible = true;

    const pose = body.pose;
    const lastFlap = pose.flap;
    let attitude: THREE.Quaternion;
    const standingNow = () => {
      const shift = reducedMotion ? 0 : Math.sin(st.clock * 0.6) * 0.02;
      const lean = reducedMotion ? 0 : Math.sin(st.clock * 0.43) * 0.015;
      // It faces as the branch (or the ledge) allows.
      v.a.subVectors(v.eye, st.pos);
      const yaw = st.stand?.yaw ?? Math.atan2(v.a.x, v.a.z);
      return v.q2.setFromEuler(v.e.set(habit.upright + shift, yaw, lean));
    };

    if (st.doing === "flying") {
      st.t += dt;
      const launch = st.airborne ? 0 : LAUNCH;
      const u = clamp(st.t < launch ? 0 : (st.t - launch) / Math.max(0.01, st.seconds - launch), 0, 1);
      locate(v.aim);
      const standing = arrivesStanding();
      if (standing) v.aim.y += habit.stand * scale;
      const far = st.from.distanceTo(v.aim);
      // Gathers pace quickly, sheds it slowly. From the air it already has its speed; in a dive it only gains.
      const k =
        st.dive === "down" ? Math.pow(u, 1.5)
        : st.dive === "up" ? 1 - Math.pow(1 - u, 1.35)
        : standing ? (st.airborne && !habit.floats ? 1 - Math.pow(1 - u, 1.75) : easeFlight(u))
        : st.airborne ? u
        : u * u * (3 - 2 * u) * 0.6 + u * 0.4;
      // Out along its own heading and up; in from below, the way a hawk stoops and rises to a branch.
      v.a.copy(st.from).addScaledVector(st.fromHeading, far * 0.3);
      v.a.y += st.dive === "down" ? 0 : Math.min(16, far * 0.1) + 0.6;
      v.b.copy(v.aim);
      if (st.dive === "down") {
        // Over the top, then down at it along a slant.
        v.c.subVectors(v.aim, st.from).setY(0).normalize();
        v.b.addScaledVector(v.c, -Math.min(70, far * 0.3)).addScaledVector(UP, Math.max(12, (st.from.y - v.aim.y) * 0.55));
      } else if (st.ring !== null) {
        const { center } = circle(st.ring || null);
        v.c.subVectors(v.aim, center).setY(0).normalize();
        // Joins the circle the way it turns.
        v.b.x += v.c.z * far * 0.3;
        v.b.z -= v.c.x * far * 0.3;
        v.a.copy(st.from).addScaledVector(st.fromHeading, far * 0.3).addScaledVector(UP, st.dive === "up" ? 6 : far * 0.08);
      } else {
        v.c.subVectors(v.aim, st.from).setY(0).normalize();
        v.b.addScaledVector(v.c, -far * 0.26).addScaledVector(UP, habit.floats ? 4 : -Math.min(22, far * 0.1));
        v.b.x += -v.c.z * far * 0.12;
        v.b.z += v.c.x * far * 0.12;
        // A cave is come at from out over the valley, level with its mouth, and
        // from the side: the viewer is brought in straight backwards, and the
        // two paths must not cross in front of the lens.
        if (st.to.at === "lookout" || (st.to.at === "home" && kind === "quetzal")) {
          const yaw = tidal(useBiomeStore.getState().biome)?Math.PI:lairSite().yaw;
          const reach = Math.min(160, far * 0.4);
          const side = st.to.at === "lookout" ? 0.9 : 0;
          v.b.copy(v.aim).add(v.c.set(Math.sin(yaw) - Math.cos(yaw) * side, 0.04, Math.cos(yaw) + Math.sin(yaw) * side).multiplyScalar(reach));
        }
      }
      const i = 1 - k;
      st.pos
        .copy(st.from)
        .multiplyScalar(i * i * i)
        .addScaledVector(v.a, 3 * i * i * k)
        .addScaledVector(v.b, 3 * i * k * k)
        .addScaledVector(v.aim, k * k * k);
      // Never through a hillside.
      if (st.to.at !== "strike" && st.dive !== "up" && u > 0.02 && u < 0.9) st.pos.y = Math.max(st.pos.y, terrainHeight(st.pos.x, st.pos.z) + 10);

      // It faces the way it is really going, and leans into its turns.
      v.c.subVectors(st.pos, st.last).divideScalar(Math.max(dt, 1e-3));
      const speed = v.c.length();
      st.speed += (speed / scale - st.speed) * damp(dt, 6);
      if (speed > 0.4) {
        const before = v.b.copy(st.heading);
        st.heading.lerp(v.c.divideScalar(speed), damp(dt, 7)).normalize();
        const turn = (before.x * st.heading.z - before.z * st.heading.x) / Math.max(dt, 1e-3);
        st.bank += (clamp(turn * 0.75, -0.95, 0.95) - st.bank) * damp(dt, 4);
      }

      const left = st.seconds - st.t;
      const stopping = standing && !habit.floats ? smoothstep(LANDING - left, 0, LANDING * 0.72) : 0;
      // Works to leave and to climb; rides the air otherwise.
      const climb = clamp(st.heading.y * 2.2, -0.6, 1);
      const working = (st.airborne && !st.dive ? 0.1 : clamp(0.95 - st.t * 0.5, 0, 1)) + Math.max(0, climb) + (0.35 + 0.35 * Math.sin(st.t * 1.5 + 1));
      const power = st.dive === "down" ? 0.05 : clamp(Math.max(working * (1 - stopping * 0.4), stopping * 0.5), 0, 1);
      st.power += (power - st.power) * damp(dt, 8);
      st.beat += dt * lerp(habit.beats[0], habit.beats[1], st.power);
      wingbeat(st.beat, st.power, v.beat);
      const glide = smoothstep(0.42 - st.power, 0, 0.3);
      mixPose(v.beat, v.glide, glide, pose);
      // Dropping fast, it draws its wings in.
      const dive = smoothstep(-st.heading.y, 0.3, 0.75) * (1 - stopping);
      pose.fold = lerp(pose.fold, 0.32, dive);
      pose.sweep = lerp(pose.sweep, 0.75, dive);
      // Feet down for the last of it.
      if (st.dive === "down") pose.reach = smoothstep(k, 0.82, 0.96);
      if (stopping > 0) {
        const flutter = wingbeat(st.beat * 1.15, 0.55, v.beat);
        v.stop.flap = 0.5 + flutter.flap * 0.7;
        v.stop.hand = flutter.hand * 0.8 + 0.08;
        mixPose(pose, v.stop, stopping, pose);
      }
      if (st.t < launch) pose.fold = 1 - smoothstep(st.t, 0, launch);
      if (!st.airborne) pose.stand = Math.max(pose.stand, 1 - smoothstep(st.t, 0, 0.75));

      v.e.set(-Math.asin(clamp(st.heading.y, -0.95, 0.95)) - stopping * 0.95, Math.atan2(st.heading.x, st.heading.z), st.bank * (1 - stopping));
      attitude = v.q.setFromEuler(v.e);
      if (!habit.floats) {
        if (stopping > 0.5) attitude.slerp(standingNow(), smoothstep(stopping, 0.5, 1) * 0.65);
        if (!st.airborne && st.t < 0.5) attitude.slerp(standingNow(), (1 - smoothstep(st.t, 0.05, 0.5)) * 0.8);
      }

      if (st.t >= st.seconds) {
        if (st.dive === "down") {
          // Got it: up and away, round the place it came from.
          const prey = (st.to as { prey: Prey }).prey;
          if (prey === "fish") {
            st.splash = 0;
            props.splash.position.copy(st.pos);
          }
          if (st.prey) body.grip.remove(st.prey);
          st.prey = prey === "motes" ? null : preyMesh(prey, scale);
          if (st.prey) body.grip.add(st.prey);
          st.caught = 1;
          st.dive = "up";
          st.ring = "";
          st.doing = "soaring";
          // Level out along the ground and lift.
          st.heading.setY(0.25).normalize();
          begin(reducedMotion ? 0.01 : clamp(st.pos.distanceTo(v.a.copy(circle(null).center)) / (habit.pace * 1.15), 4, 13), true);
        } else {
          st.dive = null;
          st.doing = st.to.at === "away" ? "hidden" : standing ? "standing" : "soaring";
          if (st.carrying && !st.showing) st.carrying = false;
          useFalconStore.getState().land(st.trip);
        }
      }
    } else if (st.doing === "soaring") {
      const { center, radius } = circle(st.ring || null);
      const pace = habit.pace * 0.62 * Math.sqrt(radius / 190);
      if (!reducedMotion) st.angle -= (dt * pace) / radius;
      st.speed += (pace / scale - st.speed) * damp(dt, 2);
      v.a.set(center.x + Math.sin(st.angle) * radius, center.y + Math.sin(st.clock * 0.35) * 7 * Math.min(1, st.since / 6), center.z + Math.cos(st.angle) * radius);
      st.since += dt;
      st.pos.lerp(v.a, damp(dt, 3));
      st.heading.lerp(v.a.set(-Math.cos(st.angle), 0.02, Math.sin(st.angle)), damp(dt, 2)).normalize();
      st.bank += (0.42 - st.bank) * damp(dt, 1.5);
      // Mostly it rides the air, with a few slow beats now and then.
      const power = smoothstep(Math.sin(st.clock * 0.55), 0.72, 0.95) * 0.6;
      st.power += (power - st.power) * damp(dt, 4);
      st.beat += dt * lerp(habit.beats[0], habit.beats[1], 0.2);
      wingbeat(st.beat, st.power, v.beat);
      mixPose(v.glide, v.beat, smoothstep(st.power, 0, 0.2), v.beat);
      for (const key of Object.keys(pose) as (keyof typeof pose)[]) pose[key] += (v.beat[key] - pose[key]) * damp(dt, 10);
      v.e.set(-0.04, Math.atan2(st.heading.x, st.heading.z), st.bank);
      attitude = v.q.setFromEuler(v.e);
      // It eats on the wing.
      if (st.caught > 0) st.caught = Math.max(0, st.caught - dt / 7);
    } else {
      st.since += dt;
      locate(v.aim);
      st.speed += (0 - st.speed) * damp(dt, 2.5);
      if (habit.floats) {
        // Hangs in the air, rising on each pulse and sinking between.
        st.power += (0.12 - st.power) * damp(dt, 1.2);
        st.beat += dt * lerp(habit.beats[0], habit.beats[1], st.power) * (st.eyes === "asleep" ? 0.6 : 1);
        const bob = reducedMotion ? 0 : Math.sin((st.beat - 0.18) * Math.PI * 2) * 0.07 + Math.sin(st.clock * 0.37) * 0.09;
        v.aim.addScaledVector(UP, bob * scale).addScaledVector(v.right, reducedMotion ? 0 : Math.sin(st.clock * 0.29) * 0.08 * scale);
        st.pos.lerp(v.aim, damp(dt, 2));
        attitude = v.q.setFromEuler(v.e.set(0, st.clock * 0.1, 0));
        st.heading.lerp(UP, damp(dt, 1.4)).normalize();
        mixPose(pose, v.rest, damp(dt, 3), pose);
      } else {
        // Takes the landing in its legs.
        const give = reducedMotion ? 0 : -0.1 * Math.exp(-st.since * 5) * Math.sin(st.since * 13) * (habit.stand / 0.5);
        st.pos.copy(v.aim).addScaledVector(UP, (habit.stand + give) * scale);
        if (body instanceof FalconModel) body.compression = -give;
        // Holds its balance a moment, then closes its wings, one last shrug as they settle.
        const shut = reducedMotion ? 1 : smoothstep(st.since, 0.09, .81 * (kind === "quetzal" ? 1.7 : 1));
        const shrug = reducedMotion || st.to.at === "lookout" ? 0 : Math.exp(-Math.pow((st.since - 1.25) / 0.16, 2)) * 0.07;
        mixPose(v.stop, v.rest, shut, pose);
        pose.fold = clamp(shut - shrug, 0, 1);
        pose.reach = reducedMotion ? 0 : 1 - smoothstep(st.since, 0, 0.22);
        pose.flap = reducedMotion ? 0 : lerp(v.stop.flap, 0, smoothstep(st.since, 0, 0.6));
        // Now and then it rouses its feathers.
        const rouse = reducedMotion ? 0 : smoothstep(Math.sin(st.clock * 0.31 + 2), 0.985, 1);
        pose.fold -= rouse * 0.05 * (0.6 + 0.4 * Math.sin(st.clock * 38));
        attitude = v.q.copy(standingNow());
        // Turns onto its branch as it folds rather than snapping to it.
        if (st.since < 0.7) attitude.copy(body.root.quaternion).slerp(standingNow(), damp(dt, 9));
        st.heading.copy(FWD).applyQuaternion(attitude).setY(0).normalize();
      }
      st.bank = 0;
    }
    st.last.copy(st.pos);

    if (habit.floats) {
      // The bell leads: upright at rest, tipped into the way it is going. Turns slowly, as if through water.
      const tip = clamp(st.speed * 0.16, 0, 1.15);
      v.a.copy(st.heading).multiplyScalar(Math.sin(tip)).addScaledVector(UP, Math.cos(tip)).normalize();
      v.q2.setFromUnitVectors(UP, v.a);
      body.root.quaternion.slerp(v.q2, damp(dt, 2.2));
    } else body.root.quaternion.copy(attitude);
    body.root.position.copy(st.pos);
    body.root.scale.setScalar(scale);

    // Eyes first: a bird's head snaps from one thing to the next and holds.
    const still = st.doing === "standing";
    const asleep = still && st.eyes === "asleep" && st.since > 3;
    st.lookFor -= dt;
    if (st.lookFor <= 0) {
      const away = still && rng.next() < (st.eyes === "viewer" ? 0.3 : 0.85);
      st.lookFor = away ? 0.5 + rng.next() * 0.9 : 1.4 + rng.next() * 2.2;
      st.glance.set(away ? (rng.next() - 0.5) * 2.2 : (rng.next() - 0.5) * 0.12, away ? (rng.next() - 0.6) * 0.5 : (rng.next() - 0.5) * 0.08, (rng.next() - 0.5) * (away ? 0.1 : 0.34));
    }
    if (asleep) {
      // Head down, turned a little into its shoulder.
      v.a.copy(st.heading).normalize();
      v.e.set(0.75 + Math.sin(st.clock * 0.5) * 0.02, Math.atan2(v.a.x, v.a.z) + 0.5, 0);
    } else {
      // On a branch it watches the forest in front of it, unless it has something to say to the viewer.
      if (still && st.eyes === "viewer" && v.eye.distanceTo(st.pos) < 160) v.a.subVectors(v.eye, st.pos);
      else v.a.copy(st.heading);
      if (kind === "falcon" && still && st.to.at === "lookout") {
        // Meet the visitor at eye level, turned enough to catch light on
        // the near eye instead of staring down the centre of the bill.
        v.a.y -= .48;
        v.a.applyAxisAngle(UP, .21);
      }
      v.a.normalize();
      v.e.set(-Math.asin(clamp(v.a.y, -1, 1)) + st.glance.y, Math.atan2(v.a.x, v.a.z) + st.glance.x * (still ? 1 : 0.2), reducedMotion ? 0 : st.glance.z);
    }
    st.look.slerp(v.q2.setFromEuler(v.e), asleep ? damp(dt, 1.2) : st.since < 0.1 ? damp(dt, 8) : damp(dt, kind === "quetzal" ? 5 : 17));
    body.gaze.copy(st.look);
    body.breath = Math.sin(st.clock * (asleep ? 0.9 : 1.9));

    // The letter.
    const held = st.carrying ? 1 : 0;
    const hold = props.letter.scale.x + (held - props.letter.scale.x) * damp(dt, 9);
    props.letter.scale.setScalar(Math.max(0.001, hold));
    props.letter.visible = hold > 0.02;
    const flown = 1 - pose.stand;
    if (kind === "falcon") {
      props.letter.position.set(0, lerp(0.02, -0.07, flown), lerp(0.13, 0.02, flown));
      props.letter.rotation.set(lerp(-0.12, 1.5, flown), 0, lerp(0.1, 0, flown));
    }
    if (st.prey) {
      st.prey.visible = st.caught > 0.01;
      st.prey.scale.setScalar((st.prey.userData.size as number) * smoothstep(st.caught, 0, 0.35));
    }
    st.splash += dt;
    props.splash.visible = st.splash < 1.4;
    if (props.splash.visible) {
      const w = st.splash / 1.4;
      props.splash.scale.setScalar((1.5 + w * 7) * (kind === "quetzal" ? 1.6 : 0.7));
      (props.splash.material as THREE.MeshBasicMaterial).opacity = (1 - w) * 0.75;
    }

    if (body instanceof FalconModel) {
      // The flare at touchdown never crosses neutral. Count its own
      // mid-stroke instead of playing sounds by a separate timer.
      const middle = pose.reach > .65 ? .57 : .1;
      if (!reducedMotion && !still && lastFlap > middle && pose.flap <= middle && st.power > .17) {
        v.a.subVectors(st.pos, v.eye);
        const distance = v.a.length();
        if (distance < 18) playWingbeat(distance, v.a.normalize().dot(v.right));
      }
      body.onStone = still && st.to.at === "lookout" && !tidal(useBiomeStore.getState().biome);
      if (body.onStone && st.stand) {
        const { mouth, yaw } = lairSite();
        v.a.subVectors(st.stand.point, mouth).applyAxisAngle(UP, -yaw);
        contact.set(v.a.x, v.a.z, reducedMotion ? 1 : smoothstep(st.since, 0, .18), 0);
      }
    }
    body.update({ dt, beat: st.beat, power: st.power, speed: st.speed });
  });

  return (
    <>
      <primitive object={body.root} />
      <primitive object={props.splash} />
    </>
  );
}

/** Where a medusa hangs by day: in the green shade under the crown of the first tree. */
function underCrown(): THREE.Vector3 | null {
  const id = useTerritoryStore.getState().accounts[0]?.id;
  const model = id ? getAccountTree(id) : null;
  if (!id || !model) return null;
  const { crownCenter: c, crownRadii: r } = model.shape;
  return accountPosition(id).add(new THREE.Vector3(c.x + r.x * 0.35, c.y - r.y * 0.95, c.z + r.z * 0.45));
}

/** 0 to 1 over a flight: away fast, an even cruise, and a long slowing into the perch. */
function easeFlight(u: number) {
  const a = 0.22;
  const b = 0.42;
  const top = 1 / (1 - a / 2 - b / 2);
  if (u < a) return (top * u * u) / (2 * a);
  if (u < 1 - b) return top * (u - a / 2);
  const r = 1 - u;
  return 1 - (top * r * r) / (2 * b);
}
