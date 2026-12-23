"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { getAccountTree, type AccountTreeModel } from "./accountTrees";
import { getFoliageAtlas } from "./foliageAtlas";
import {
  MAX_LIMBS,
  createBarkDepthMaterial,
  createBarkMaterial,
  createFoliageMaterial,
  createTreeUniforms,
  floraDebug,
} from "./floraMaterials";
import { Landmark } from "../biomes/TidalWorld";
import { accountSlotIndex } from "../layout";
import { genesis } from "../genesis/genesisState";
import { accountGrowth, accountScale } from "../genesis/timeline";

export interface TreeVisualState {
  /** 0 withered … 1 thriving. */
  vitality: number;
  /** Per limb: 0 normal, 1 dormant. */
  dormant: number[];
  /** Per limb: 0..1 fresh spring growth. */
  spring: number[];
  /** Per limb emphasis: 1 present, 0 quieted. */
  focus: number[];
  /** Whole-tree quieting (filters, other account active). */
  dim: number;
  /** Hover / selection lift. */
  glow: number;
}

interface Props {
  accountId: string;
  position: THREE.Vector3;
  /** Read every frame; the tree eases toward it. */
  stateRef: React.MutableRefObject<TreeVisualState>;
  onSelect?: () => void;
  onHover?: (hovered: boolean) => void;
  children?: (model: AccountTreeModel) => React.ReactNode;
}

function ease(current: number, target: number, rate: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function AccountTree({ accountId, position, stateRef, onSelect, onHover, children }: Props) {
  const model = useMemo(() => getAccountTree(accountId), [accountId]);
  const uniforms = useMemo(() => createTreeUniforms(stateRef.current.vitality), [stateRef]);
  const bark = useMemo(
    () =>
      createBarkMaterial(model?.biome === "redwood" ? "redwood" : "oak", uniforms, {
        color: model?.biome === "kelp" ? "#686327" : model?.biome === "redwood" ? "#6f5040" : model?.biome === "mangrove" ? "#6a5a48" : "#706252",
        moss: model?.biome === "mangrove" ? 0.35 : 0.72,
      }),
    [uniforms, model],
  );
  const barkDepth = useMemo(() => createBarkDepthMaterial(uniforms), [uniforms]);
  const foliage = useMemo(() => createFoliageMaterial(getFoliageAtlas(model?.biome === "mangrove" ? "laurel" : "broad"), uniforms, { sunlit: 0.45 }), [uniforms, model]);

  useEffect(
    () => () => {
      bark.dispose();
      barkDepth.dispose();
      foliage.material.dispose();
      foliage.depth.dispose();
    },
    [bark, barkDepth, foliage],
  );

  const group = useRef<THREE.Group>(null);
  useFrame((_, rawDt) => {
    const dt = floraDebug.settle ? 10 : Math.min(rawDt, 0.1);
    const s = stateRef.current;
    // Genesis: the tree shoots up from a seed and comes into leaf, in its turn.
    const grow = genesis.running ? accountGrowth(genesis.t, Math.max(0, accountSlotIndex(accountId))) : 1;
    uniforms.uGrow.value = grow;
    // Never quite zero: the tree stays in the scene so its shaders are ready when its turn comes.
    const size = Math.max(0.0002, accountScale(grow));
    if (group.current && group.current.scale.x !== size) group.current.scale.setScalar(size);
    // Health changes are deliberately slow so a transformation is watchable.
    uniforms.uVitality.value = ease(uniforms.uVitality.value, s.vitality, 1.1, dt);
    uniforms.uDim.value = ease(uniforms.uDim.value, s.dim, 4, dt);
    uniforms.uGlow.value = ease(uniforms.uGlow.value, s.glow, 6, dt);
    for (let i = 0; i < MAX_LIMBS; i++) {
      uniforms.uLimbDormant.value[i] = ease(uniforms.uLimbDormant.value[i], s.dormant[i] ?? 0, 1.4, dt);
      uniforms.uLimbSpring.value[i] = ease(uniforms.uLimbSpring.value[i], s.spring[i] ?? 0, 1.2, dt);
      uniforms.uLimbFocus.value[i] = ease(uniforms.uLimbFocus.value[i], s.focus[i] ?? 1, 5, dt);
    }
  });

  const hit = useMemo(() => {
    if (!model) return null;
    const { crownRadii, crownTop } = model.shape;
    const r = Math.max(crownRadii.x, crownRadii.z) * 0.72;
    const g = new THREE.CylinderGeometry(r, r * 0.45, crownTop, 12, 1);
    g.translate(0, crownTop / 2, 0);
    return g;
  }, [model]);
  useEffect(() => () => hit?.dispose(), [hit]);

  if (!model || !hit) return null;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect?.();
  };

  return (
    <group ref={group} position={position}>
      {(model.biome === "kelp" || model.biome === "mangrove") && (
        <Landmark
          kelp={model.biome === "kelp"}
          seed={model.account.seed}
          height={model.shape.crownTop}
          state={stateRef}
          trunk={model.shape.branches[0]}
          accountId={model.accountId}
          fruitHang={model.fruitHang}
        />
      )}
      <>
        <mesh
          geometry={model.geometries.bark}
          material={bark}
          customDepthMaterial={barkDepth}
          castShadow
          receiveShadow
        />
        {/* Kelp has fronds of its own (Landmark), coloured by the same health; a land crown would poke out of them. */}
        {model.biome !== "kelp" && (
          <mesh
            geometry={model.geometries.foliage}
            material={foliage.material}
            customDepthMaterial={foliage.depth}
            castShadow
            receiveShadow
            raycast={() => undefined}
          />
        )}
      </>
      <mesh
        geometry={hit}
        onClick={handleClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover?.(true);
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onHover?.(false);
        }}
      >
        <meshBasicMaterial visible={false} />
      </mesh>
      {children?.(model)}
    </group>
  );
}
