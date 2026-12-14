// Match the dome, the far edge of the tidal water and the air between them.
export const COAST_GLSL = /* glsl */ `
vec3 coastAir(vec3 d){
 vec3 horizonRay=normalize(vec3(d.x,.006,d.z));
 float glow=pow(max(0.,dot(horizonRay,uSunDir)),6.);
 float twilight=smoothstep(-.23,.015,uSunDir.y)*(1.-smoothstep(.09,.34,uSunDir.y));
 vec3 veil=skyGradient(horizonRay);
 vec3 peach=mix(vec3(.85,.32,.19),vec3(1.85,.71,.26),glow);
 return mix(veil,peach,twilight*.72);
}
`
