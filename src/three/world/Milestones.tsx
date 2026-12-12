"use client";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";
import { useFrame } from "@react-three/fiber";
import { useTerritoryStore, type TerritoryState } from "@/store/useTerritoryStore";
import { accountPosition } from "../layout";
import { getAccountTree } from "../flora/accountTrees";

export function celebration(s: TerritoryState, prev: TerritoryState) {
  if (
    s.reducedMotion ||
    s.demo.active ||
    prev.demo.active ||
    s.baseline !== prev.baseline ||
    s.resetEpoch !== prev.resetEpoch ||
    s.journal.length !== prev.journal.length + 1
  )
    return;
  const e = s.journal.at(-1);
  if (!e) return;
  const a = e.action;
  if (a.type === "win" && s.latestWin?.eventId === e.id) return { account: s.latestWin.accountId, win: true };
  if (a.type === "status" && a.status === "meeting" && s.notices !== prev.notices && s.prospectsById[a.person])
    return { account: s.prospectsById[a.person].accountId, win: false };
}

// Pollen catches the light just above the canopy. Keep one draw call and no per-frame allocations.
export function Milestones() {
  const ref = useRef<T.Points>(null);
  const data = useMemo(() => {
    const g = new T.BufferGeometry(),
      a = new T.BufferAttribute(new Float32Array(140 * 3), 3);
    g.setAttribute("position", a);
    const m = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { strength: { value: 0 }, tint: { value: new T.Color() } },
      vertexShader: `varying float k;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;k=.55+.45*sin(position.y*.34+position.x);gl_PointSize=clamp(3400./max(1.,-p.z),4.,26.)*(.65+.35*k);}`,
      fragmentShader: `uniform float strength;uniform vec3 tint;varying float k;void main(){vec2 p=gl_PointCoord-.5;float d=dot(p,p);gl_FragColor=vec4(tint,(exp(-d*12.)*.33+exp(-d*110.)*2.5)*strength*(.46+.54*k));}`,
    });
    return { g, m, a, elapsed: 0, win: false, height: 0 };
  }, []);
  useEffect(
    () =>
      useTerritoryStore.subscribe((s, p) => {
        const group = ref.current;
        if (!group) return;
        if (
          s.reducedMotion ||
          s.demo.active ||
          s.baseline !== p.baseline ||
          s.journal.length < p.journal.length ||
          s.journal.at(-1)?.action.type === "reopen"
        )
          group.visible = false;
        if (s.journal === p.journal) return;
        const e = celebration(s, p);
        if (!e) return;
        data.win = e.win;
        data.height = getAccountTree(e.account)?.shape.crownTop ?? 130;
        data.elapsed = 0;
        data.m.uniforms.tint.value.set(e.win ? "#ffd273" : "#c7ffac");
        data.g.setDrawRange(0, e.win ? 140 : 68);
        group.position.copy(accountPosition(e.account));
        group.visible = true;
      }),
    [data],
  );
  useFrame((_, dt) => {
    const group = ref.current;
    if (!group?.visible) return;
    const t = (data.elapsed += dt) / (data.win ? 3.25 : 2.4);
    if (t >= 1) {
      group.visible = false;
      return;
    }
    data.m.uniforms.strength.value = Math.sin(t * Math.PI) ** 0.7;
    for (let i = 0; i < data.g.drawRange.count; i++) {
      const u = i * 2.399 + t * 1.2,
        k = ((i * 71) % 139) / 139;
      const r = data.height * (0.14 + 0.22 * k + (data.win ? 0.22 : 0.095) * t);
      data.a.setXYZ(
        i,
        r * Math.cos(u),
        data.height * (0.45 + k * 0.49 + 0.76 * t - 0.42 * t * t) + 2 * Math.sin(4 * u),
        r * Math.sin(u),
      );
    }
    data.a.needsUpdate = true;
  });
  return (
    <points
      ref={ref}
      visible={false}
      geometry={data.g}
      material={data.m}
      frustumCulled={false}
      raycast={() => undefined}
    />
  );
}
