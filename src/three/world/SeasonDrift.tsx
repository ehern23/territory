import { useMemo } from "react";
import * as T from "three";
import { useLiveUniforms } from "../useLiveUniforms";
import { createRng } from "@/lib/random";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";
import { useTerritoryStore } from "@/store/useTerritoryStore";

// The same wind field carries blossom, floating pollen, leaves and snow.
// Wrap in world space so rotating or moving the camera does not drag the flakes.
export function SeasonDrift() {
  const light = useTerritoryStore((s) => s.isTouch);
  const seed = useMemo(() => {
    const r = createRng(431);
    return new T.Float32BufferAttribute(
      Float32Array.from({ length: (light ? 1100 : 2800) * 3 }, () => r.next()),
      3,
    );
  }, [light]);
  const uniforms = useMemo(
    () => ({ tm: floraGlobals.uTime, weights: floraGlobals.uSeasons, night: skyUniforms.uNight }),
    [],
  );
  const materialArgs = useLiveUniforms(uniforms);
  return (
    <points frustumCulled={false} raycast={() => undefined}>
      <bufferGeometry>
        <primitive object={seed} attach="attributes-position" />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        args={materialArgs}
        vertexShader={`
 uniform float tm,night;
 uniform vec3 weights;
 varying vec4 tint;varying vec2 spin;varying float shape;
 void main(){
 float summer=max(0.,1.-dot(weights,vec3(1.)));
 float h=fract(position.x*1267.);
 float count=dot(weights,vec3(.32,1.,.16))+.05*summer;
 float phase=tm*(1.+position.z)+h*21.;
 vec3 p=position*140.;
 p.y-=tm*(.6+position.x*.65)*dot(vec4(weights,summer),vec4(8.,5.5,3.,-.56));
 p.x+=tm*(1.4+position.y)+sin(phase)*(.9+weights.x*1.8);
 p.z+=1.1*cos(phase*.6)+tm*.54;
 p=mod(p-cameraPosition+70.,140.)-70.;
 vec4 mv=viewMatrix*vec4(cameraPosition+p,1.);
 gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp((130.+290.*weights.x+70.*weights.z)/max(2.,-mv.z),1.3,17.);
 vec3 c=vec3(1.,.44,.08)*weights.x+vec3(.9,.96,1.)*weights.y+vec3(1.,.75,.78)*weights.z+vec3(1.,.87,.39)*summer;
 float visible=(1.-smoothstep(45.,69.,length(p)))*smoothstep(.6,4.,length(p))*(1.-smoothstep(.6,.82,night)*.65);
 tint=vec4(c,visible*smoothstep(h,h+.04,count)*(.73-.3*summer));
 spin=vec2(cos(phase),sin(phase));shape=weights.x+weights.z*.6;
 }`}
        fragmentShader={`varying vec4 tint; varying vec2 spin; varying float shape;
 void main(){vec2 q=gl_PointCoord-.5;q=mat2(spin.x,spin.y,-spin.y,spin.x)*q;q.y*=1.+shape*1.35;gl_FragColor=vec4(tint.rgb,tint.a*(1.-smoothstep(.17,.5,length(q))));}`}
      />
    </points>
  );
}
