// Shared screen-space water during the handoff. Both shaders pass display RGB
// and the same clock: t is seconds since the prologue reached the sea (negative before).
// Directional wave trains warp one another and spread the sun across the chop.
export const SWELL = /* glsl */ `
vec3 firstSwell(vec2 uv, float aspect, float t, vec3 deep) {
  // Still falling toward it: the waves open out as they come up, quickly at
  // first and ever more gently, with no stop where one shader hands to the other.
  float fall = t < 0.0 ? 1.0 - 0.5 * t + 0.55 * t * t : 0.42 + 0.58 * exp(-t * 0.862);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * fall;
  p.y *= 1.8;
  vec2 slope = vec2(0.0);
  float h = 0.0;
  for (int i = 0; i < 7; i++) {
    float k = float(i);
    vec2 d = vec2(sin(k * 4.2 + 0.3), cos(k * 4.2 + 0.3));
    float freq = 15.0 * exp2(0.83 * k);
    float a = dot(p, d) * freq + t * sqrt(freq) * 0.24;
    slope += d * cos(a) / (1.0 + k * 0.3);
    h += sin(a) / (1.0 + k);
    p += d * sin(a) * 0.34 / freq;
  }
  vec2 sun = vec2((p.x + 0.19 + p.y * 0.13) * 3.2, p.y - 0.55);
  float path = exp(-dot(sun, sun));
  vec2 facet = slope - vec2(sun.x * 1.9, 1.5 - sun.y);
  float r = dot(facet, facet);
  return deep * (1.0 + 0.09*h + 0.09*slope.y)
    + vec3(0.065, 0.17, 0.22) * (0.38 + 0.32*p.y + 0.50*path)
    + vec3(1.0, 0.91, 0.72) * path * (0.55*exp(-6.0*r) + 0.13*exp(-0.75*r));
}
`;
