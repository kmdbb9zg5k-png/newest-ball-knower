// The color and depth of the actual field share one render target. The HUD is
// drawn separately by the browser, so neither the score nor controls are filtered.
export function fieldFocus(eye,target,phase,replay){
 const depth=Math.hypot(target[0]-eye[0],target[1]-eye[1],target[2]-eye[2]);
 const passing=phase==='flight'||phase==='pass';
 // Keep the pocket, crossing routes and closing defenders readable. A sideline
 // replay has a longer lens than an interactive throw.
 return [Math.max(2,depth),replay?1.24:passing?.35:phase==='dead'?1.18:1];
}

const vertex=`#version 300 es
out vec2 uv;
void main(){
 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D field;
uniform highp sampler2D distances;
uniform vec2 lens;
uniform vec2 pixel;
in vec2 uv;
out vec4 result;
float lum(vec3 c){return dot(c,vec3(.25,.62,.13));}
void main(){
 // The main camera uses a .1 to 250 yard perspective frustum.
 float depth=texture(distances,uv).r;
 float z=.1/(1.-depth*.9996);
 float farBlur=smoothstep(lens.x+2.,lens.x+28.,z);
 float closeBlur=1.-smoothstep(.28,.65,z/lens.x);
 float blur=max(farBlur,closeBlur*.6)*lens.y;
 vec3 c=texture(field,uv).rgb;
 if(blur>.07){
  // Irregular aperture taps avoid repeating distant railings. Keep the
  // brightest stadium lamps luminous as their light spreads over the crowd.
  vec2 r=vec2(pixel.x/pixel.y,1.)*blur*.0051;
  vec3 light=c*c;
  const vec2 disk[8]=vec2[8](vec2(.38,.12),vec2(-.17,.54),vec2(-.53,-.08),
   vec2(.18,-.54),vec2(.90,-.26),vec2(.41,.80),vec2(-.78,.55),vec2(-.53,-.81));
  for(int i=0;i<8;i++){
   vec3 s=texture(field,uv+r*disk[i]).rgb;
   light+=s*s;
  }
  c=mix(c,sqrt(light/9.),smoothstep(.07,.42,blur));
 }else{
  // Edge-aware reconstruction on in-focus pads and yard stripes. Narrow
  // filtering along the edge preserves the center of the jersey lettering.
  vec2 e=pixel*.65;
  vec3 a=texture(field,uv-e).rgb,b=texture(field,uv+vec2(e.x,-e.y)).rgb;
  vec3 d=texture(field,uv+vec2(-e.x,e.y)).rgb,f=texture(field,uv+e).rgb;
  vec2 g=vec2(lum(a+d-b-f),lum(a+b-d-f));
  float n=length(g);
  vec2 axis=pixel*vec2(g.y,-g.x)*(.59/max(n,.01));
  vec3 edge=(texture(field,uv-axis).rgb+texture(field,uv+axis).rgb)*.5;
  c=mix(c,edge,.74*smoothstep(.11,.64,n));
 }
 // Hold the stadium a little below exposure on the field. Warm direct light,
 // cool reflected light and a soft optical falloff separate players from seats.
 float l=lum(c);
 float bowl=smoothstep(19.,56.,z);
 c=mix(vec3(l),c,1.03-.22*bowl);
 c+=c*(1.-c)*(c-.485)*.52;
 c+=vec3(-.014,.006,.025)*(1.-l)+vec3(.019,.009,-.015)*l*l;
 c*=1.-.18*bowl*(1.-smoothstep(.56,.94,l));
 vec2 corner=uv*2.-1.;
 c*=1.-.16*smoothstep(.28,1.95,dot(corner,corner));
 result=vec4(c,1.);
}`;

// No per-frame allocation of textures or readback. A missing attachment,
// unsupported shader or over-budget viewport leaves direct rendering intact.
export function createFieldLens(gl,compile){
 let program=null,target=null,field=null,depth=null,w=0,h=0,vao=null,uniforms;
 let disabled=false;
 function release(){
  if(field)gl.deleteTexture(field);
  if(depth)gl.deleteTexture(depth);
  if(target)gl.deleteFramebuffer(target);
  target=field=depth=null;w=h=0;
 }
 function texture(format,filter){
  const t=gl.createTexture();
  if(!t)throw Error('Field texture unavailable');
  gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
  for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);
  gl.texStorage2D(gl.TEXTURE_2D,1,format,w,h);
  return t;
 }
 return {
  release,
  begin(width,height){
   if(disabled||!width||!height||width*height>2400000){release();return false}
   if(target&&width===w&&height===h){gl.bindFramebuffer(gl.FRAMEBUFFER,target);return true}
   try{
    release();
    if(!program){
     program=compile(gl,vertex,fragment);
     vao=gl.createVertexArray();
     uniforms=['field','distances','lens','pixel'].map(k=>gl.getUniformLocation(program,k));
    }
    w=width;h=height;
    target=gl.createFramebuffer();
    if(!target)throw Error('No field buffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.activeTexture(gl.TEXTURE0);
    field=texture(gl.RGBA8,gl.LINEAR);
    depth=texture(gl.DEPTH_COMPONENT24,gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,field,0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete field buffer');
    return true;
   }catch{
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);release();disabled=true;
    return false;
   }
  },
  finish(focus){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.depthMask(false);
   gl.useProgram(program);gl.bindVertexArray(vao);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,field);
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,depth);
   gl.uniform1i(uniforms[0],0);gl.uniform1i(uniforms[1],1);
   gl.uniform2fv(uniforms[2],focus);gl.uniform2f(uniforms[3],1/w,1/h);
   gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
   gl.bindVertexArray(null);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
  }
 };
}
