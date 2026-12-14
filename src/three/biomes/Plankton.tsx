import * as T from "three";
import { useLiveUniforms } from "../useLiveUniforms";
import { useMemo } from "react";
import { createRng } from "@/lib/random";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";
import { useTerritoryStore } from "@/store/useTerritoryStore";

export function Plankton() {
  const lite = useTerritoryStore((s) => s.isTouch);
  const seed = useMemo(() => {
    const rng = createRng(1953);
    return new T.Float32BufferAttribute(
      Float32Array.from({ length: (lite ? 2800 : 6400) * 3 }, () => rng.next()),
      3,
    );
  }, [lite]);
  const uniforms = useMemo(() => ({ tm: floraGlobals.uTime, night: skyUniforms.uNight }), []);
  const materialArgs = useLiveUniforms(uniforms);
  return (
    <points frustumCulled={false} raycast={() => undefined}>
      <bufferGeometry>
        <primitive attach="attributes-position" object={seed} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        blending={T.AdditiveBlending}
        depthWrite={false}
        args={materialArgs}
        vertexShader={`
 uniform float tm,night;
 varying vec3 hue; varying float alpha;
 void main(){
 vec3 q=(position-.5)*vec3(1400.,285.,1400.)+vec3(0.,114.,-100.);
 float a=tm*.5+position.y*34.;
 q.xz+=vec2(sin(a+q.z*.003),cos(.61*a))*5.;q.y+=2.*cos(a*.5);
 vec4 mv=viewMatrix*vec4(q,1.);gl_Position=projectionMatrix*mv;
 float blink=pow(.5+.5*sin(a*1.63+position.x*530.),6.);
 gl_PointSize=clamp((245.+night*740.)/max(1.,-mv.z),1.2,15.);
 alpha=(.19+.72*night)*(blink+.16)*(1.-smoothstep(450.,1250.,-mv.z));
 hue=mix(vec3(.45,.8,.88),vec3(.01,1.73,1.9),night);
 }`}
        fragmentShader={`varying vec3 hue; varying float alpha;void main(){
 float r=length(gl_PointCoord-.5);
 gl_FragColor=vec4(hue,alpha*(1.-smoothstep(.01,.49,r)));}
 `}
      />
    </points>
  );
}
