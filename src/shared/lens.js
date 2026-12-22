// The artwork is the optical texture. The independent Windows plane supplies
// real desktop blur beneath the transparent parts. No desktop pixels are read.
function makeLens(canvas) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
  });
  if (!gl) throw Error("WebGL 2 unavailable");
  const program = gl.createProgram();
  function shader(type, source) {
    const obj = gl.createShader(type);
    gl.shaderSource(obj, source);
    gl.compileShader(obj);
    if (!gl.getShaderParameter(obj, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(obj));
    gl.attachShader(program, obj);
    gl.deleteShader(obj);
  }
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
    uniform vec2 viewport;
    out vec2 position;
    void main() {
      vec2 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      position=vec2(uv.x,1.-uv.y)*viewport;
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    in vec2 position;
    out vec4 pixel;
    uniform sampler2D album, prior;
    uniform float density;
uniform float fade, oldMip;
    uniform vec3 first, second;
    uniform vec4 bounds;
    uniform vec3 seam;
    uniform vec2 pointer;
    uniform float radius, reveal, frost, mip;
    vec3 sampleArt(vec2 uv,float level) {
      return mix(textureLod(prior,uv,max(0.,oldMip-level)).rgb,textureLod(album,uv,max(0.,mip-level)).rgb,fade);
    }
    void main(){
      vec2 halfSize=bounds.zw*.5;
      vec2 p=position-bounds.xy-halfSize;
      vec2 q=abs(p)-halfSize+radius;
      // Both WebGL surfaces continue through the joint with a common UV space.
      vec2 local=position-bounds.xy;
      if(seam.x>0. && (local.y<0. || local.y>=bounds.w)){pixel=vec4(0);return;}
      if(seam.z>0. && p.y>0. && local.x<seam.x) q.y=-radius;
      if(seam.z==0. && seam.x>0. && p.y<0. && local.x<seam.x) q.y=-radius;
      float d=radius-length(max(q,0.))-min(max(q.x,q.y),0.);
      if(d<-.8){pixel=vec4(0);return;}
      float edge=1.-smoothstep(0.,mix(6.,15.,reveal),d);
      vec2 n=sign(p)*normalize(max(q,vec2(.0001)));
      float slope=edge*.945;
      vec3 normal=vec3(n*slope,sqrt(max(.0,1.-slope*slope)));
      vec3 ray=refract(vec3(0,0,-1),normal,1./1.49);
      vec2 uv=p/bounds.zw+.5;
      if(seam.x>0.) {
         float span=seam.z>0.?seam.x:bounds.z;
         uv.x=local.x/span;
         uv.y=seam.z>0.?local.y/(bounds.w+seam.z):(local.y+seam.y)/(bounds.w+seam.y);
      }
      vec2 bent=uv+ray.xy/max(.2,-ray.z)*mix(22.,74.,reveal)/bounds.zw;
      vec3 room=sampleArt(.5+(uv-.5)*.92, mix(2.6,1.85,reveal));
      vec3 refracted=sampleArt(bent, mix(2.,4.6,edge));
      vec3 color=mix(room,refracted,edge*.94);
      float luma=dot(color,vec3(.24,.65,.11));
      color=mix(vec3(luma),color,1.26);
      color=color*(.54-.23*smoothstep(.54,.82,uv.y))/(.78+luma*.48)+vec3(.046,.048,.064);
      vec3 dye=mix(first,second,smoothstep(.06,1.2,uv.x*.51+uv.y*.74));
      color=mix(color,dye*(.51-.17*smoothstep(.48,.85,uv.y))+.034,.61-.32*edge);
      color+=first*.09*(1.-uv.x)*uv.y;
      // Compress bright album highlights under white text and controls.
      color/=1.+.86*max(.0,dot(color,vec3(.24,.65,.11))-.18);
      vec2 light=normalize(vec2(-.58,-.82)+pointer*.54);
      float rim=pow(max(0.,dot(n,light)),3.)+.61*pow(max(0.,dot(-n,light)),4.);
      float glint=exp(-length(uv-(pointer*.5+.5))*5.);
      float base=pow(max(0.,dot(n,normalize(vec2(.54,.84)+pointer*.24))),4.);
      float caustic=exp(-pow(abs(d-3.3)/2.3,2.));
      color+=vec3(.93,.965,1.)*((.028+.08*rim+.13*glint)*edge+(.13+.54*rim+.21*glint+.12*base)*(1.-smoothstep(.1,1.65,d))+.086*base*caustic);
      color+=vec3(.05,.052,.06)*pow(1.-uv.y,3.)+.025*glint;
      float opacity=mix(mix(.73,.78,reveal),.99,1.-smoothstep(12.,20.,d));
      opacity=mix(density,opacity,smoothstep(0.,.95,edge));if(frost>.5)opacity=1.;
      pixel=vec4(color,opacity*smoothstep(-.6,.6,d));
    }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = (name) => gl.getUniformLocation(program, name);
  const u = Object.fromEntries(
    [
      "bounds",
      "seam",
      "radius",
      "reveal",
      "frost",
      "pointer",
      "mip",
      "oldMip",
      "first",
      "second",
      "fade",
      "density",
    ].map((k) => [k, loc(k)]),
  );
  gl.uniform1i(loc("album"), 0);
  gl.uniform1i(loc("prior"), 1);
  const textures = [gl.createTexture(), gl.createTexture()];
  textures.forEach((texture, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
  });
  const viewport = loc("viewport");
  function resize(w, h) {
    const size = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(w * size);
    canvas.height = Math.round(h * size);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(viewport, w, h);
  }
  resize(canvas.clientWidth || 420, canvas.clientHeight || 592);
  function upload(img, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
    if (img)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([83, 91, 120, 255]),
      );
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1f(
      unit ? u.oldMip : u.mip,
      Math.log2(img?.naturalWidth || img?.width || 1),
    );
  }
  function art(img, previous = img) {
    upload(img, 0);
    upload(previous, 1);
  }
  art(null);
  return {
    art,
    resize,
    draw(b, p, x, y, fade, palette) {
      gl.uniform1f(u.fade, fade);
      gl.uniform3fv(u.seam, b.seam || [0, 0, 0]);
      gl.uniform1f(u.density, b.density ?? 0.78);
      gl.uniform3fv(u.first, palette.slice(0, 3));
      gl.uniform3fv(u.second, palette.slice(3));
      gl.uniform4f(u.bounds, b.x, b.y, b.width, b.height);
      gl.uniform1f(u.radius, b.radius);
      gl.uniform1f(u.reveal, p);
      gl.uniform1f(u.frost, b.opaque ? 1 : 0);
      gl.uniform2f(u.pointer, x, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
