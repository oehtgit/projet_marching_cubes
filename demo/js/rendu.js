// AFFICHAGE WebGL 2 (aucune bibliothèque). Rien ici ne concerne l'algorithme :
// on reçoit des triangles et on les dessine.

const SOLEIL = (() => { const s = [0.55, 0.62, 0.38], l = Math.hypot(...s); return s.map((x) => x / l); })();

// Ombre et occlusion calculées par sommet en relisant le champ scalaire :
// s'il y a de la roche sur le trajet vers le soleil, le point est à l'ombre.
function eclairer(g, iso, m) {
  const n = m.positions.length / 3, lum = new Float32Array(n * 2);
  const e = Math.max(1.6, g.pas * 1.2); // on s'écarte de la surface pour ne pas se faire de l'ombre à soi-même
  for (let s = 0; s < n; s++) {
    const q = 3 * s, P = m.positions, N = m.normales;
    const x = P[q] + N[q] * e, y = P[q + 1] + N[q + 1] * e, z = P[q + 2] + N[q + 2] * e;
    let ombre = 1;
    for (let d = 0.5; d < 60 && ombre > 0; d += 1.2) {
      const Y = y + SOLEIL[1] * d;
      if (Y > MONDE[1]) break;
      if (g.lire(x + SOLEIL[0] * d, Y, z + SOLEIL[2] * d) >= iso) ombre -= 0.5;
    }
    let libre = 0;
    for (const [dx, dy, dz] of DIRECTIONS) {
      if (dx * N[q] + dy * N[q + 1] + dz * N[q + 2] < 0.1) { libre += 0.5; continue; }
      let ok = 1;
      for (let d = 2; d < 13; d += 2.6) if (g.lire(x + dx * d, y + dy * d, z + dz * d) >= iso) { ok = d / 18; break; }
      libre += ok;
    }
    lum[2 * s] = Math.max(0, ombre);
    lum[2 * s + 1] = libre / DIRECTIONS.length;
  }
  return lum;
}
const DIRECTIONS = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1])
  if (x || y || z) { const l = Math.hypot(x, y, z); DIRECTIONS.push([x / l, y / l, z / l]); }

const VS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 l;
uniform mat4 M; out vec3 P, N; out vec2 L;
void main(){ P=p; N=n; L=l; gl_Position=M*vec4(p,1.); }`;
const FS = `#version 300 es
precision highp float; in vec3 P, N; in vec2 L; out vec4 o;
uniform vec3 soleil, monde, oeil; uniform float eau, facettes, uni, bord; uniform int mode;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  if(mode==1){ o=vec4(.06,.10,.12,.55); return; }                       // fil de fer
  if(mode==2){ float f=pow(1.-abs(normalize(oeil-P).y),3.); o=vec4(mix(vec3(.10,.42,.52),vec3(.65,.83,.90),f),.72); return; }
  vec3 g=normalize(cross(dFdx(P),dFdy(P))), n=facettes>.5?g:normalize(N);
  vec3 c; bool mur=min(min(P.x,P.z),min(monde.x-P.x,monde.z-P.z))<bord && abs(g.y)<.2 && max(abs(g.x),abs(g.z))>.97;
  if(uni>.5) c=vec3(.88,.55,.25);
  else {
    float y=P.y;
    vec3 roche=mix(vec3(.46,.40,.36),vec3(.58,.51,.45),.5+.5*sin(y*1.7+sin(P.x*.15)+cos(P.z*.13)));
    vec3 sol=mix(vec3(.80,.72,.50),vec3(.42,.54,.27),smoothstep(eau+.6,eau+2.4,y));
    sol=mix(sol,vec3(.31,.43,.23),smoothstep(18.,27.,y)); sol=mix(sol,vec3(.95,.97,1.),smoothstep(30.,33.5,y));
    c=mix(roche,sol,smoothstep(.55,.78,n.y)*smoothstep(.25,.5,L.y));
    if(mur) c=mix(vec3(.36,.29,.25),vec3(.50,.41,.34),.5+.5*sin(y*1.1));
  }
  float d=max(dot(n,soleil),0.)*L.x, ciel=.5+.5*n.y, ao=clamp(L.y*1.25,0.,1.);
  if(mur){ ao=.9; d=max(dot(n,soleil),0.)*.8; }
  vec3 e=d*vec3(1.15,1.02,.84)+ao*ao*mix(vec3(.26,.24,.24),vec3(.46,.55,.68),ciel)+.05;
  o=vec4(pow(c*e,vec3(.92)),1.);
}`;

const perspective = (f, a, n, r) => [f / a,0,0,0, 0,f,0,0, 0,0,(r + n) / (n - r),-1, 0,0,2 * r * n / (n - r),0];
const croix = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const norme = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const scal = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const mul = (A, B) => { const r = []; for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) r.push(A[l]*B[4*c]+A[l+4]*B[4*c+1]+A[l+8]*B[4*c+2]+A[l+12]*B[4*c+3]); return r; };

class Rendu {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error("WebGL 2 indisponible dans ce navigateur");
    const prog = this.prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    this.u = (nom) => gl.getUniformLocation(prog, nom);
    this.blocs = new Map();
    this.cam = { az: 0.75, el: 0.5, dist: 135, cible: [MONDE[0] / 2, 15, MONDE[2] / 2] };
    this.eau = this.tampon({ positions: [1,0,1, MONDE[0]-1,0,1, MONDE[0]-1,0,MONDE[2]-1, 1,0,MONDE[2]-1], normales: Array(12).fill(0), indices: [0,2,1,0,3,2] }, new Float32Array(8));
  }
  tampon(m, lum) {
    const gl = this.gl, vao = gl.createVertexArray(), bufs = [];
    gl.bindVertexArray(vao);
    const remplir = (cible, data) => { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(cible, b); gl.bufferData(cible, data, gl.STATIC_DRAW); };
    [[m.positions, 3], [m.normales, 3], [lum, 2]].forEach(([d, n], k) => {
      remplir(gl.ARRAY_BUFFER, new Float32Array(d)); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, 0, 0);
    });
    remplir(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.indices));
    const fil = gl.createVertexArray(); gl.bindVertexArray(fil);
    [3, 3, 2].forEach((n, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, bufs[k]); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, 0, 0); });
    const L = new Uint32Array(m.indices.length * 2);
    for (let t = 0, q = 0; t < m.indices.length; t += 3) for (let k = 0; k < 3; k++) { L[q++] = m.indices[t + k]; L[q++] = m.indices[t + (k + 1) % 3]; }
    remplir(gl.ELEMENT_ARRAY_BUFFER, L);
    gl.bindVertexArray(null);
    return { vao, fil, bufs, n: m.indices.length };
  }
  liberer(b) { b.bufs.forEach((x) => this.gl.deleteBuffer(x)); this.gl.deleteVertexArray(b.vao); this.gl.deleteVertexArray(b.fil); }
  definirBloc(cle, m, lum) {
    if (this.blocs.has(cle)) this.liberer(this.blocs.get(cle));
    this.blocs.delete(cle);
    if (m.indices.length) this.blocs.set(cle, this.tampon(m, lum));
  }
  vider() { this.blocs.forEach((b) => this.liberer(b)); this.blocs.clear(); }
  repere() {
    const { az, el, dist, cible } = this.cam;
    const w = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
    const u = norme(croix([0, 1, 0], w));
    return { o: cible.map((c, k) => c + w[k] * dist), u, v: croix(w, u), w };
  }
  rayon(px, py) { // direction du regard sous la souris
    const r = this.canvas.getBoundingClientRect(), { o, u, v, w } = this.repere();
    const X = ((px - r.left) / r.width * 2 - 1) * r.width / r.height / 2, Y = (1 - (py - r.top) / r.height * 2) / 2;
    return { o, d: norme([0, 1, 2].map((k) => u[k] * X + v[k] * Y - w[k])) };
  }
  dessiner({ eau, fil, facettes, uni, pas, zMax }) {
    const gl = this.gl, c = this.canvas, dpr = devicePixelRatio || 1;
    const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (!W || !H) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0.86, 0.92, 0.95, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const { o, u, v, w } = this.repere();
    const V = [u[0],v[0],w[0],0, u[1],v[1],w[1],0, u[2],v[2],w[2],0, -scal(u,o),-scal(v,o),-scal(w,o),1];
    gl.uniformMatrix4fv(this.u("M"), false, mul(perspective(2, W / H, 1, 600), V));
    gl.uniform3fv(this.u("soleil"), SOLEIL); gl.uniform3fv(this.u("monde"), [MONDE[0], MONDE[1], zMax]); gl.uniform1f(this.u("bord"), pas * 1.1); gl.uniform3fv(this.u("oeil"), o);
    gl.uniform1f(this.u("eau"), eau); gl.uniform1f(this.u("facettes"), facettes ? 1 : 0); gl.uniform1f(this.u("uni"), uni ? 1 : 0);
    gl.uniform1i(this.u("mode"), 0);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    for (const b of this.blocs.values()) { gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (fil) { gl.uniform1i(this.u("mode"), 1); for (const b of this.blocs.values()) { gl.bindVertexArray(b.fil); gl.drawElements(gl.LINES, b.n * 2, gl.UNSIGNED_INT, 0); } }
    if (eau > 0 && !uni) {
      gl.bindVertexArray(this.eau.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.eau.bufs[0]);
      const a = pas + 0.05, X = MONDE[0] - a, Z = zMax - a;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([a,eau,a, X,eau,a, X,eau,Z, a,eau,Z]), gl.DYNAMIC_DRAW);
      gl.uniform1i(this.u("mode"), 2); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
