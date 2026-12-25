varying wPos: vec3f;
varying n: vec3f;
varying t: vec2f;
varying leafData: vec4f;
uniform solar: vec4f;
uniform style: vec4f;
uniform shadow: f32;
uniform scale: f32;
uniform cameraPosition: vec3f;
fn hash(p:vec2f)->f32{
 var a=fract(vec3f(p.xyx)*0.1031);
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
fn noise(p:vec2f)->f32{
 let f=fract(p);let h=f*f*(3.0-2.0*f);
 let i=floor(p);
 return mix(mix(hash(i),hash(i+vec2f(1,0)),h.x),mix(hash(i+vec2f(0,1)),hash(i+1.0),h.x),h.y);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let p=fragmentInputs.wPos;
 let n=normalize(fragmentInputs.n);
 let uv=fragmentInputs.t;
 let day=uniforms.solar.w;
 let d=dot(n,uniforms.solar.xyz);
 let facing=normalize(uniforms.cameraPosition-p);
 var col=vec3f(0);
#ifdef WOOD
 let grain=vec2f(uv.x*52.0,uv.y*7.0);
 let ridge=noise(grain+noise(grain*0.5)*3.0);
 let strength=uniforms.style.x;
 let value=0.84+strength*(0.34*noise(grain*4.0)+0.24*ridge-0.25-0.32*smoothstep(.66,.85,ridge));
 col=mix(vec3f(.20,.145,.11),vec3f(.58,.43,.29),max(0.0,d)*.85+.15)*value;
#endif
#ifdef LEAF
 let data=fragmentInputs.leafData;
 let vein=min(abs(uv.x),min(abs(abs(uv.x)*0.67-uv.y),abs(abs(uv.x)*0.09-uv.y)));
 let veins=1.0-smoothstep(.004,.011,vein);
 let edge=smoothstep(.25,.88,length(uv));
 let tint=mix(vec3f(.105,.335,.142),vec3f(.55,.745,.095),data.x*.68+data.y*.26);
 let diffuse=0.52+abs(d)*.54;
 let back=pow(max(dot(-facing,uniforms.solar.xyz),0.0),3.0)*uniforms.style.y;
 col=mix(vec3f(.74,.53,.16),tint,smoothstep(.0,.72,data.y))*(diffuse+.13*edge+veins*.20)+vec3f(.55,.58,.10)*back;
 col*=.74+.26*data.z;
 if(uniforms.style.w>0.5){
 col=select(mix(vec3f(.035,.28,.75),vec3f(1,.41,.065),max(0.0,data.z)),vec3f(.6),data.z<0.0);}
#endif
#if defined(GROUND) || defined(WOOD) || defined(LEAF)
 var soil=uniforms.shadow>0.5;
#ifdef GROUND
 soil=true;
#endif
 if(soil){
 let q=p.xz;
 let depth=length(p-uniforms.cameraPosition);
 let detail=1.0-smoothstep(.25,4.0,depth);
 let pattern=.45*noise(q*2.0)+.30*noise(q*12.0)+.25*mix(.5,noise(q*67.0),detail);
 let grass=mix(vec3f(.29,.39,.28),vec3f(.56,.65,.43),pattern);
 let dirt=mix(vec3f(.22,.142,.095),vec3f(.52,.39,.24),pattern);
 let r=length(q);
 let sz=.05+.065*uniforms.scale;
 col=mix(dirt,grass,smoothstep(.2,1.4,r/sz+noise(q*12.0)-.5));
 col*=1.0-.6*exp(-r*r/(sz*sz*.32));
 col*=1.0-uniforms.shadow*day*.42;
 let fog=smoothstep(1.15,12.0,depth/max(.7,uniforms.scale*.68));
 col=mix(col,vec3f(.84,.858,.72),fog);
 }
#endif
 let twilight=1.0-smoothstep(.0,.55,uniforms.solar.y);
 let tone=mix(vec3f(1),vec3f(1.18,.83,.62),twilight*.72);
 fragmentOutputs.color=vec4f(col*mix(vec3f(.27,.36,.59),tone,day),1);
}
