// INTERFACE. Les réglages peuvent aussi venir de l'adresse (index.html#onglet=terrain&grottes=0.1),
// ce qui a servi à produire les images de la présentation.
const $ = (id) => document.getElementById(id);
const URLP = new URLSearchParams(location.hash.slice(1));
const param = (nom, defaut) => (URLP.has(nom) ? Number(URLP.get(nom)) : defaut);
if (param("capture", 0)) document.body.classList.add("capture");

function preparer(canvas) { // canvas 2D à la bonne taille
  const d = devicePixelRatio || 1, c = canvas.getContext("2d");
  canvas.width = canvas.clientWidth * d; canvas.height = canvas.clientHeight * d;
  c.setTransform(d, 0, 0, d, 0, 0);
  return [c, canvas.clientWidth, canvas.clientHeight];
}
function disque(c, x, y, r, plein) {
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = plein ? "#111" : "#fff"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#111"; c.stroke();
}

// ---------------------------------------------------------------- 1. carrés
const grilleCours = [[8,9,7,6,3],[7,3,5,3,2],[8,1,7,8,4],[8,6,4,2,6],[9,8,3,7,6]]; // diapo 19
let donnees2 = URLP.get("donnees") === "relief" ? "relief" : "cours", place2 = null;
function dessinerCarres() {
  const [c, W, H] = preparer($("c2")); c.clearRect(0, 0, W, H);
  const iso = Number($("iso2").value), opt = { interpolation: $("interp2").checked, separer: $("separer").checked };
  $("vIso2").textContent = iso;
  $("dCours").classList.toggle("actif", donnees2 === "cours"); $("dRelief").classList.toggle("actif", donnees2 === "relief");
  const n = donnees2 === "cours" ? 4 : 96, T = Math.min(W, H) * 0.84, p = T / n, x0 = (W - T) / 2, y0 = (H - T) / 2;
  const trace = (segs, ep, coul) => { c.beginPath(); for (const [A, B] of segs) { c.moveTo(x0 + A[0]*p, y0 + A[1]*p); c.lineTo(x0 + B[0]*p, y0 + B[1]*p); } c.lineWidth = ep; c.lineCap = "round"; c.strokeStyle = coul; c.stroke(); };
  place2 = { x0, y0, p };
  if (donnees2 === "cours") {
    $("aide2").textContent = "Cliquer une valeur pour l'augmenter (clic droit : diminuer). Noir : valeur ≥ c.";
    c.strokeStyle = "#9aa7a3"; c.lineWidth = 1.5;
    for (let k = 0; k <= n; k++) { c.beginPath(); c.moveTo(x0, y0+k*p); c.lineTo(x0+T, y0+k*p); c.moveTo(x0+k*p, y0); c.lineTo(x0+k*p, y0+T); c.stroke(); }
    trace(marchingSquares(grilleCours, iso, opt), 5, "#d9701e");
    c.font = "bold 22px Calibri";
    grilleCours.forEach((l, j) => l.forEach((v, i) => { disque(c, x0+i*p, y0+j*p, 9, v >= iso); c.fillStyle = "#17352f"; c.fillText(v, x0+i*p+14, y0+j*p+26); }));
  } else {
    $("aide2").textContent = "Altitudes du terrain vues de dessus. Courbes fines : une isovaleur par unité. Courbe épaisse : isovaleur choisie.";
    const { hauteur } = creerTerrain({ graine: param("graine", 31) });
    const g = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => hauteur(i, j) / 4));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = g[j][i], t = Math.max(0, Math.min(1, (v - 1.5) / 7));
      c.fillStyle = v * 4 < 12.5 ? "#a9cfdb" : `rgb(${205 + 40*t - 60*(1-t)},${222 - 20*t},${165 + 10*t - 20*(1-t)})`;
      c.fillRect(x0 + i*p, y0 + j*p, p + 1, p + 1);
    }
    for (let k = 1; k < 40; k++) trace(marchingSquares(g, k / 2, opt), k % 4 ? 0.9 : 2, "#8a5a33");
    if (!param("sansiso", 0)) trace(marchingSquares(g, iso, opt), 5, "#d9480f");
  }
}
const clicCarres = (delta) => (e) => {
  e.preventDefault();
  if (donnees2 !== "cours") return;
  const i = Math.round((e.offsetX - place2.x0) / place2.p), j = Math.round((e.offsetY - place2.y0) / place2.p);
  if (grilleCours[j] && grilleCours[j][i] !== undefined) { grilleCours[j][i] = (grilleCours[j][i] + delta + 10) % 10; dessinerCarres(); }
};
$("c2").onclick = clicCarres(1); $("c2").oncontextmenu = clicCarres(-1);
$("dCours").onclick = () => { donnees2 = "cours"; dessinerCarres(); }; $("dRelief").onclick = () => { donnees2 = "relief"; dessinerCarres(); };
$("iso2").value = param("iso2", 5); $("interp2").checked = !!param("interp2", 1); $("separer").checked = !!param("separer", 0);
for (const id of ["iso2", "interp2", "separer"]) $(id).oninput = dessinerCarres;

// ---------------------------------------------------------------- 2. un cube
let config = param("config", 8), angle = [param("ax", -0.32), param("ay", 0.3)], projetes = [];
function dessinerCube() {
  const [c, W, H] = preparer($("cc")); c.clearRect(0, 0, W, H);
  const E = Math.min(W, H) * 0.5, [a, b] = angle;
  const proj = ([x, y, z]) => {
    x -= 0.5; y -= 0.5; z -= 0.5;
    const X = x*Math.cos(a) + z*Math.sin(a), Z = -x*Math.sin(a) + z*Math.cos(a), Y = y*Math.cos(b) - Z*Math.sin(b), D = y*Math.sin(b) + Z*Math.cos(b);
    const k = E * 4 / (4 - D); return [W/2 + X*k, H/2 - Y*k, D];
  };
  projetes = SOMMETS.map(proj);
  const milieu = ARETES.map(([p, q]) => proj(SOMMETS[p].map((x, k) => (x + SOMMETS[q][k]) / 2)));
  const tris = ($("t87cube").checked ? TABLE_1987 : TABLE)[config];
  const coupees = codeAretes(config);
  ARETES.forEach(([p, q]) => { c.beginPath(); c.moveTo(...projetes[p].slice(0,2)); c.lineTo(...projetes[q].slice(0,2)); c.lineWidth = 2.5; c.strokeStyle = Math.min(projetes[p][2], projetes[q][2]) < -0.5 ? "#b9c5c1" : "#6f837c"; c.stroke(); });
  [...tris].sort((s, t) => s.reduce((m, e) => m + milieu[e][2], 0) - t.reduce((m, e) => m + milieu[e][2], 0)).forEach((t) => {
    c.beginPath(); t.forEach((e, k) => c[k ? "lineTo" : "moveTo"](milieu[e][0], milieu[e][1])); c.closePath();
    c.fillStyle = "rgba(224,138,60,.72)"; c.fill(); c.lineWidth = 2; c.strokeStyle = "#8f4510"; c.stroke(); });
  c.font = "17px Calibri";
  milieu.forEach(([x, y], e) => { const on = (coupees >> e) & 1; c.fillStyle = on ? "#b04e0c" : "#7d8f89"; if (on) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } c.fillText("e" + e, x + 8, y - 7); });
  c.font = "bold 20px Calibri";
  projetes.forEach(([x, y], s) => { disque(c, x, y, 12, (config >> s) & 1); c.fillStyle = "#17352f"; c.fillText("v" + s, x + 17, y - 12); });
  const bin = config.toString(2).padStart(8, "0");
  $("infoCube").textContent = `config  = ${bin.slice(0,4)} ${bin.slice(4)}\n        = ${config}\narêtes  = ${coupees.toString(2).padStart(12, "0")}\n        = ${coupees}\n\n${tris.length} triangle(s)\n${tris.map((t) => "(" + t.join(", ") + ")").join("\n")}`;
}
const CAS = [0, 1, 3, 5, 20, 7, 21, 26, 15, 27, 60, 23, 30, 90, 29]; // un représentant par cas, dans l'ordre du cours (0 à 14)
$("cas").innerHTML = CAS.map((c) => `<button data-config="${c}">${c}</button>`).join("");
document.querySelectorAll("[data-config]").forEach((b) => (b.onclick = () => { config = Number(b.dataset.config); dessinerCube(); }));
$("t87cube").oninput = dessinerCube;

// Glisser / cliquer, commun au cube et au terrain
function souris(canvas, glisser, clic) {
  let d = null;
  canvas.onpointerdown = (e) => { d = { x: e.clientX, y: e.clientY, bouge: 0 }; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.bouge += Math.abs(dx) + Math.abs(dy); if (d.bouge > 4) glisser(dx, dy); };
  canvas.onpointerup = (e) => { if (d && d.bouge <= 4) clic(e); d = null; };
}
souris($("cc"), (dx, dy) => { angle[0] += dx * 0.01; angle[1] = Math.max(-1.5, Math.min(1.5, angle[1] + dy * 0.01)); dessinerCube(); }, (e) => {
  const s = projetes.map(([x, y]) => Math.hypot(x - e.offsetX, y - e.offsetY)), m = Math.min(...s);
  if (m < 28) { config ^= 1 << s.indexOf(m); dessinerCube(); }
});

// ---------------------------------------------------------------- 3. terrain
const PAS = [8, 4, 2, 1.5, 1], BLOC = 16;
const DEFAUT = { relief: 22, octaves: 5, bruit3D: 9, grottes: 0.1, graine: 31, iso: 0, pas: 4, interp: 1, t87: 0, lisse: 1, fil: 0, eau: 12, rayon: 6, coupe: 0 };
const ETAPES = {
  "1. Relief lisse": { relief: 22, octaves: 1, bruit3D: 0, grottes: 0 },
  "2. Fractal": { relief: 22, octaves: 5, bruit3D: 0, grottes: 0 },
  "3. Surplombs": { relief: 22, octaves: 5, bruit3D: 14, grottes: 0 },
  "4. Grottes": { relief: 22, octaves: 5, bruit3D: 9, grottes: 0.1 },
  "Surface du cours": { cours: 1 },
};
let rendu, g, coursActif = !!param("cours", 0), tMC = 0, triangles = new Map(), infoSculpt = "";
const val = (id) => ($(id).type === "checkbox" ? $(id).checked : id === "pas" ? PAS[$(id).value] : Number($(id).value));
for (const id in DEFAUT) {
  const el = $(id);
  if (el.type === "checkbox") el.checked = !!param(id, DEFAUT[id]); else el.value = param(id, DEFAUT[id]);
  el.oninput = () => { etiquettes();
    if (["lisse", "fil", "eau", "rayon"].includes(id)) return dessiner3();
    if (["iso", "interp", "t87"].includes(id)) return mailler();
    if (id !== "pas" && id !== "coupe") coursActif = false;
    echantillonnerTout(); };
}
function etiquettes() { for (const id in DEFAUT) { const s = $(id).parentNode.querySelector("span"); if (s) s.textContent = val(id); } }
$("etapes").innerHTML = Object.keys(ETAPES).map((n) => `<button>${n}</button>`).join("");
[...$("etapes").children].forEach((b) => (b.onclick = () => {
  const e = ETAPES[b.textContent]; coursActif = !!e.cours;
  for (const k in e) if (k !== "cours") $(k).value = e[k];
  etiquettes(); echantillonnerTout();
}));

function echantillonnerTout() {
  const p = val("pas"); infoSculpt = "";
  g = new Grille(MONDE[0] / p, MONDE[1] / p, MONDE[2] / p, p);
  if (coursActif) echantillonnerSurfaceDuCours(g);
  else echantillonner(g, creerTerrain({ graine: val("graine"), octaves: val("octaves"), relief: val("relief"), bruit3D: val("bruit3D"), grottes: val("grottes") }), val("coupe"));
  mailler();
}
// Découpage en blocs de 16 x 16 x 16 cubes : après une retouche, seuls les blocs touchés sont recalculés.
function mailler(zone) {
  if (!zone) { rendu.vider(); triangles.clear(); }
  const [i0, j0, k0, i1, j1, k1] = zone || [0, 0, 0, g.nx, g.ny, g.nz];
  const premier = (a) => Math.floor(Math.max(0, a - 2) / BLOC), dernier = (a, n) => Math.floor(Math.min(n - 1, a + 1) / BLOC);
  let t = 0, nb = 0;
  for (let c = premier(k0); c <= dernier(k1, g.nz); c++) for (let b = premier(j0); b <= dernier(j1, g.ny); b++) for (let a = premier(i0); a <= dernier(i1, g.nx); a++) {
    const z = [a*BLOC, b*BLOC, c*BLOC, Math.min(g.nx, (a+1)*BLOC), Math.min(g.ny, (b+1)*BLOC), Math.min(g.nz, (c+1)*BLOC)];
    const t0 = performance.now();
    const m = marchingCubes(g, val("iso"), { interpolation: val("interp"), table: val("t87") ? TABLE_1987 : TABLE, zone: z });
    t += performance.now() - t0; nb++;
    const cle = a + "," + b + "," + c;
    triangles.set(cle, { tri: m.indices.length / 3, act: m.cubesActifs });
    rendu.definirBloc(cle, m, eclairer(g, val("iso"), m));
  }
  if (zone) infoSculpt = `\nretouche     ${nb} bloc(s) sur ${triangles.size}\n             ${t.toFixed(1)} ms`; else tMC = t;
  dessiner3();
}
function dessiner3() {
  rendu.dessiner({ eau: val("eau"), fil: val("fil"), facettes: !val("lisse"), uni: coursActif, pas: g.pas, zMax: coursActif ? MONDE[2] : Math.round(g.nz * (1 - val("coupe"))) * g.pas });
  let tri = 0, act = 0; for (const x of triangles.values()) { tri += x.tri; act += x.act; }
  const N = (x) => x.toLocaleString("fr-FR"), cubes = g.nx * g.ny * g.nz;
  $("stats").textContent = `grille       ${g.nx} x ${g.ny} x ${g.nz}\ncubes        ${N(cubes)}\ncubes actifs ${N(act)} (${(100*act/cubes).toFixed(0)} %)\ntriangles    ${N(tri)}\nMC           ${tMC.toFixed(0)} ms${infoSculpt}` + (coursActif ? `\nk = ${-10 - val("iso")}` : "");
}
// Lancer de rayon dans le champ : premier point où f >= c
function viser(px, py) {
  const { o, d } = rendu.rayon(px, py);
  for (let t = 0; t < 400; t += 0.4) { const P = o.map((x, k) => x + d[k] * t); if (g.lire(...P) >= val("iso")) return P; }
  return null;
}
function retoucher(P, signe) { mailler(sculpter(g, P, val("rayon"), signe * 14)); }

const erreur = (e) => { $("stats").textContent = "Erreur : " + e.message; console.error(e); };
try {
  rendu = new Rendu($("c3"));
  Object.assign(rendu.cam, { az: param("az", 0.75), el: param("el", 0.5), dist: param("dist", 150) });
  rendu.cam.cible = [param("cx", 48), param("cy", 15), param("cz", 48)];
  souris($("c3"), (dx, dy) => { rendu.cam.az -= dx * 0.006; rendu.cam.el = Math.max(-0.3, Math.min(1.5, rendu.cam.el + dy * 0.006)); dessiner3(); },
    (e) => { if (!e.shiftKey && !e.ctrlKey) return; const P = viser(e.clientX, e.clientY); if (P) retoucher(P, e.shiftKey ? -1 : 1); });
  $("c3").onwheel = (e) => { e.preventDefault(); rendu.cam.dist = Math.max(30, Math.min(300, rendu.cam.dist * Math.exp(e.deltaY * 0.001))); dessiner3(); };
} catch (e) { erreur(e); }

// ---------------------------------------------------------------- onglets
let ongletActif;
function redessiner() { if (ongletActif === "carres") dessinerCarres(); else if (ongletActif === "cube") dessinerCube(); else if (rendu) { if (!g) echantillonnerTout(); else dessiner3(); } }
function onglet(nom) {
  ongletActif = nom;
  document.querySelectorAll("section").forEach((s) => s.classList.toggle("actif", s.id === nom));
  document.querySelectorAll("[data-onglet]").forEach((b) => b.classList.toggle("actif", b.dataset.onglet === nom));
  redessiner();
}
document.querySelectorAll("[data-onglet]").forEach((b) => (b.onclick = () => onglet(b.dataset.onglet)));
addEventListener("resize", redessiner);
etiquettes();
onglet(URLP.get("onglet") || "terrain");
// creuser=x,y pixels (répétable) : reproduit des clics, pour les captures
for (const c of URLP.getAll("creuser")) { const P = viser(...c.split(",").map(Number)); if (P) { retoucher(P, -1); retoucher(P, -1); } }
