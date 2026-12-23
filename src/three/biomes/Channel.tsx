import { useMemo } from "react";
import * as T from "three";
import { useLiveUniforms } from "../useLiveUniforms";
import { useFrame } from "@react-three/fiber";
import { getFbmTexture } from "../world/noiseTexture";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";
import { coastalClock } from "./tides";
import { SKY_GRADIENT_GLSL } from "../sky/skyGlsl";
import { COAST_GLSL } from "./coastGlsl";

export const ripples = Array.from({ length: 8 }, () => new T.Vector4(0, 0, -100, 0));
let head = 0;
export function impact(x: number, z: number, strength: number) {
  ripples[head++ % ripples.length].set(x, z, floraGlobals.uTime.value, strength);
}
export function Channel({ shade }: { shade: T.Texture }) {
  const uniforms = useMemo(
    () => ({
      uSunDir: skyUniforms.uSunDir,
      uHorizon: skyUniforms.uHorizon,
      uZenith: skyUniforms.uZenith,
      uSunGlow: skyUniforms.uSunGlow,
      moon: skyUniforms.uMoonDir,
      illum: skyUniforms.uMoonIllum,
      night: skyUniforms.uNight,
      cover: skyUniforms.uCloudCover,
      noiseMap: { value: getFbmTexture() },
      shade: { value: shade },
      tm: floraGlobals.uTime,
      tide: { value: 0 },
      wakes: { value: ripples },
    }),
    [shade],
  );
  useFrame(() => {
    uniforms.tide.value = coastalClock.tide;
  });
  const materialArgs = useLiveUniforms(uniforms);
  return (
    <mesh rotation-x={-Math.PI / 2} renderOrder={2} raycast={() => undefined}>
      <planeGeometry args={[16000, 16000]} />
      <shaderMaterial
        args={materialArgs}
        transparent
        depthWrite={false}
        side={T.DoubleSide}
        forceSinglePass
        vertexShader={`
 varying vec3 wp;uniform float tide;
 void main(){wp=(modelMatrix*vec4(position,1.)).xyz;wp.y+=tide;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}
 `}
        fragmentShader={`
 uniform vec3 uSunDir,uHorizon,uZenith,uSunGlow,moon;
 uniform float tm,tide,night,illum,cover;
 uniform sampler2D noiseMap,shade;
 uniform vec4 wakes[8];
 varying vec3 wp;
 ${SKY_GRADIENT_GLSL}
 ${COAST_GLSL}
 float n(vec2 q){return texture2D(noiseMap,q).r;}
 void main(){
 vec2 q=wp.xz;
 vec3 v=normalize(cameraPosition-wp);
 float rangeToEye=distance(cameraPosition,wp);
 float edge=texture2D(shade,.5+q/3500.).r;
 float swell=n(q*.002+vec2(.0035,-.0052)*tm);
 vec2 fine=vec2(n(q*.016+vec2(.011,-.009)*tm),n(q.yx*.023+vec2(-.013,.009)*tm))-.5;
 vec2 slope=vec2(sin(dot(q,vec2(.32,.22))+tm*1.81+3.1*swell),cos(dot(q,vec2(.13,-.41))-tm*1.35+4.*swell))*.043;
 slope+=vec2(swell-.5,n(q*.0047-tm*.002)-.5)*.2+fine*.2;
 // Cat's-paws: small wind ripples, lost to distance before they can shimmer.
 slope+=(vec2(n(q*.071+vec2(.021,.013)*tm),n(q.yx*.083-vec2(.017,.023)*tm))-.5)*.24*(1.-smoothstep(40.,300.,rangeToEye));
 float ring=0.;
 for(int i=0;i<8;i++){
   vec4 hit=wakes[i]; float age=tm-hit.z;
   if(age<0.||age>4.)continue;
   vec2 delta=q-hit.xy;float r=length(delta); float phase=r-7.*age;
   float amp=hit.w*exp(-.13*phase*phase)*(1.-smoothstep(0.,4.,age));
   slope+=delta/(r+.1)*sin(phase*3.)*amp*.31;
   ring+=amp;
 }
 vec3 normal=normalize(vec3(slope.x,1.,slope.y));
 vec3 refl=reflect(-v,normal);
 float f=pow(1.-max(dot(v,normal),0.),3.);
 vec3 light=skyGradient(normalize(vec3(refl.x,abs(refl.y),refl.z)));
 float canopy=texture2D(shade,.5+(q+refl.xz*min(105.,25./max(.1,refl.y)))/3500.).r;
 vec3 c=mix(vec3(.014,.066,.05),vec3(.052,.2,.15),swell)*(1.-.85*night);
 c=mix(c,light,.05+.72*f);
 c=mix(c,vec3(.014,.044,.025)*(1.-.88*night),smoothstep(.06,.79,canopy)*.85);
 c*=1.-edge*.71;
 float shine=pow(max(0.,dot(refl,uSunDir)),440.)*smoothstep(-.03,.04,uSunDir.y);
 float silver=pow(max(0.,dot(refl,moon)),320.)*smoothstep(0.,.12,moon.y);
 c+=(uSunGlow*shine*3.8+vec3(.55,.79,1.)*silver*illum*1.7)*(1.-cover*.83);
 float foam=smoothstep(.55,.89,edge+fine.y*.37)*smoothstep(.36,.78,swell);
 float luminous=smoothstep(.5,.79,swell+.22*fine.y)*smoothstep(.3,.82,n(q*.003+tm*.001)+fine.x*.3);
 c+=vec3(.4,.65,.62)*(.11*foam+.15*ring)*(1.-night);
 c+=vec3(.004,.77,1.16)*night*(luminous*.82+foam*.44+ring*1.28);
 float mist=smoothstep(780.,2600.,rangeToEye);
 c=mix(c,coastAir(-v),mist);
 gl_FragColor=vec4(c,mix(clamp(.5+.34*f+.12*edge+.06*ring,.25,.92),1.,mist));
 }`}
      />
    </mesh>
  );
}
