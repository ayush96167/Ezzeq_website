// Each of the 127 bands is a beveled glass fin on a closed, undulating path.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 section;
uniform vec4 mixState;
uniform vec4 view;
uniform vec2 scale;
out vec3 normal, position;
out float depth, band;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 orient(vec3 p){
 p.xz=rot(view.y)*p.xz;
 p.yz=rot(-.48+view.z)*p.yz;
 p.xy=rot(-.24)*p.xy;
 return p;
}
void main(){
 float a=float(gl_InstanceID)*6.2831853/127.;
 float t=view.x;
 vec3 X=vec3(cos(a),sin(a),0), Y=vec3(-sin(a),cos(a),0), Z=vec3(0,0,1);
 float wave=sin(a*3.+t*.77);
 vec3 center=X*(.96+.09*wave)+Z*(.36+.16*mixState.x)*sin(2.*a+t*.62);
 float radius=.45+.13*sin(2.*a+t+.6)+.065*wave+mixState.y*.11+view.w*.085*cos(a*8.-t*5.);
 float twist=1.5*a+.35*sin(t+a)+mixState.z*.7;
 vec2 local=rot(twist)*vec2(cos(section.x)*1.16,sin(section.x)*.81);
 vec2 n=rot(twist)*vec2(cos(section.x)/1.16,sin(section.x)/.81);
 vec3 ray=X*local.x+Z*local.y;
 vec3 p=center+radius*section.y*ray+Y*section.z;
 position=orient(p);
 normal=orient(normalize(normalize(n.x*X+n.y*Z)*cos(section.w)+Y*sin(section.w)));
 depth=section.y;
 band=a;
 gl_Position=vec4(position.xy*scale,-position.z*.4,1.-.09*position.z);
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 position, normal;
in float depth,band;
uniform vec4 mixState;
out vec4 color;
float panel(float d,float w){return exp(-d*d/(w*w));}
void main(){
 vec3 N=normalize(normal), V=normalize(vec3(0,0,9)-position), R=reflect(-V,N);
 float fres=pow(1.-abs(dot(N,V)),3.);
 float l=dot(R,normalize(vec3(.46,.81,-.31)));
 float sky=.5+.5*R.y;
 float f=.5+.5*sin(5.*band+R.x*3.+position.y*4.);
 float bright=.16+.86*sky+.26*f;
 vec3 blue=mix(vec3(.008,.028,.32),vec3(.065,.25,1.),sky*sky);
 vec3 glass=mix(blue,vec3(.68,.86,1.),smoothstep(.18,.92,position.y+.45*R.z+mixState.z*.23));
 glass*=bright*(.48+.52*depth);
 glass+=vec3(.18,.39,1.)*(panel(l+.23,.18)+.5*fres);
 glass*=.32+.68*smoothstep(-.45,.82,position.z+.44);
 glass+=vec3(.65,.84,1.)*(panel(l-.54,.09)+.87*panel(R.x+.74,.045)+.55*panel(l+.8,.035));
 glass+=vec3(.65,.81,1.)*(.55*fres+.31*panel(depth-.995,.009));
 glass+=vec3(.85,.95,1.)*panel(l-.58,.027);
 color=vec4(glass,1.);
}`;

export function sculpture(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
 if(!gl) return null;
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
   const shader=gl.createShader(type);
   gl.shaderSource(shader,src);
   gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
   gl.attachShader(program,shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const profile=[[0,-.015,-1.571],[.95,-.015,-1.571],[.993,-.012,-.84],[1,0,0],[.993,.012,.84],[.95,.015,1.571],[0,.015,1.571]];
 const verts=[];
 for(let j=1;j<profile.length;j++){
   for(let i=0;i<=72;i++){
     for(const k of [j-1,j]) verts.push(i*Math.PI/36,...profile[k]);
   }
 }
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);
 gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
 gl.enable(gl.DEPTH_TEST);
 const [scale,view,mix]=['scale','view','mixState'].map(k=>gl.getUniformLocation(program,k));
 return (time,yaw,pitch,beat,state)=>{
   const w=canvas.width,h=canvas.height,size=Math.min(w/1.98,h/1.97);
   gl.viewport(0,0,w,h);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform2f(scale,Math.min(.51,size*1.13/w),size/h);
   gl.uniform4f(view,time,yaw,pitch,beat);
   gl.uniform4f(mix,state.soundstage,state.reverb,state.tilt,0);
   for(let i=0;i<6;i++) gl.drawArraysInstanced(gl.TRIANGLE_STRIP,i*146,146,127);
 };
}


