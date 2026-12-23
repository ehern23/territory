import { useEffect, useMemo } from "react";
import { BlendFunction, Effect } from "postprocessing";

/**
 * The last touch of contrast, as an S-curve with a toe: it deepens shade and
 * lifts light around the middle, and flattens out at both ends. A straight
 * contrast stretch sends everything below about a tenth to pure black, and in
 * a forest that is most of what stands under a tree.
 */
const FRAG = /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
  // Pivots low: most of a forest sits well under mid grey, and should stay readable.
  c += 1.25 * (c - 0.23) * c * (1.0 - c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.1);
  outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
}
`;

export function Grade() {
  const effect = useMemo(() => new Effect("GradeEffect", FRAG, { blendFunction: BlendFunction.SET }), []);
  useEffect(() => () => effect.dispose(), [effect]);
  return <primitive object={effect} dispose={null} />;
}
