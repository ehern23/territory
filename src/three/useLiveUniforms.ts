import { useMemo } from "react";
import type { ShaderMaterialParameters } from "three";

// Fiber merges a JSX uniforms prop by shallow-copying each entry. Passing
// uniforms at construction keeps scalar clocks and weather linked by reference.
// Keep the constructor argument stable so React updates don't recreate the GPU material.
export function useLiveUniforms(uniforms: NonNullable<ShaderMaterialParameters["uniforms"]>) {
  return useMemo<[ShaderMaterialParameters]>(() => [{ uniforms }], [uniforms]);
}
