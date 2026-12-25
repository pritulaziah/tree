uniform solar: vec4f;
uniform style: vec4f;
varying ray: vec3f;
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let v=normalize(fragmentInputs.ray);
 let s=uniforms.solar;
 let day=s.w;
 let dusk=1.0-smoothstep(0.0,.5,s.y);
 let h=pow(max(v.y,0.0),.57);
 let horizon=mix(vec3f(.94,.95,.82),vec3f(1,.70,.45),dusk);
 let blue=mix(horizon,vec3f(.23,.60,.83),h);
 let night=mix(vec3f(.17,.235,.36),vec3f(.025,.063,.155),h);
 let delta=length(v-s.xyz);
 let glow=uniforms.style.z*(exp(-delta*5.0)*.58+.78*exp(-delta*18.0));
 let sun=1.0-smoothstep(.023,.027,delta);
 let haze=mix(night,blue,day);
 let hills=.025*sin(v.x*14.0+v.z*5.0)+.012*sin(v.x*38.0+v.z*7.0)+.004*sin(v.z*87.0+v.x*83.0);
 let ridge=1.0-smoothstep(.012+hills,.021+hills,v.y);
 let scenery=mix(haze,mix(vec3f(.197,.277,.40),vec3f(.64,.71,.61),day),.36*ridge);
 let color=scenery+vec3f(1,.79,.49)*day*(glow+sun);
 fragmentOutputs.color=vec4f(color,1);
}
