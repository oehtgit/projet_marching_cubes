// MARCHING CUBES (cours, diapos 24 à 42)
//
// Numérotation du « cube logique » de la diapo 41 :
//
//        4 ----4---- 5
//       /|          /|        config = v7 v6 v5 v4 v3 v2 v1 v0  (1 octet, 256 cas)
//      7 8         5 9        arêtes verticales : 8 (0-4), 9 (1-5), 10 (2-6), 11 (3-7)
//     /  |        /  |
//    7 ----6---- 6   |        y vers le haut, z vers l'observateur
//    |   0 ----0-|-- 1
//   11  3       10  1
//    | /         | /
//    3 ----2---- 2

const SOMMETS = [[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0,1,0],[1,1,0],[1,1,1],[0,1,1]];
const ARETES = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];

// Les 6 faces, sommets parcourus dans le sens direct vus de l'extérieur du cube.
const FACES = [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]];

const areteEntre = (a, b) =>
  ARETES.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));
const memeFace = (e, f) =>
  FACES.some((F) => [...ARETES[e], ...ARETES[f]].every((s) => F.includes(s)));
const nbInterieurs = (config) => {
  let n = 0;
  for (let k = 0; k < 8; k++) n += (config >> k) & 1;
  return n;
};

// ---------------------------------------------------------------------------
// Construction de la table TABLE[config] = [[a,b,c], ...] (a, b, c = n° d'arêtes)
//
// Plutôt que de recopier 256 lignes, on les déduit du cas 2D : chaque face du
// cube est une cellule de Marching Squares.
//  1. sur chaque face, un segment par groupe de sommets intérieurs consécutifs
//     (une face ambiguë donne donc 2 segments, qui SÉPARENT les intérieurs) ;
//  2. mis bout à bout, les segments des 6 faces forment des polygones fermés ;
//  3. chaque polygone est découpé en triangles.
// Deux cubes voisins appliquent la même règle à leur face commune : les bords
// coïncident toujours, la surface n'a pas de trou.
// ---------------------------------------------------------------------------
function polygones(config) {
  const interieur = (s) => (config >> s) & 1;
  const suivant = {};
  for (const F of FACES) {
    for (let k = 0; k < 4; k++) {
      // début d'un groupe : on passe de l'extérieur à l'intérieur
      if (interieur(F[k]) || !interieur(F[(k + 1) % 4])) continue;
      let m = k + 1;
      while (interieur(F[(m + 1) % 4])) m++;
      const entree = areteEntre(F[k], F[(k + 1) % 4]);
      const sortie = areteEntre(F[m % 4], F[(m + 1) % 4]);
      suivant[entree] = sortie;
    }
  }
  const resultat = [];
  const vus = new Set();
  for (const depart of Object.keys(suivant).map(Number)) {
    if (vus.has(depart)) continue;
    const poly = [];
    for (let e = depart; !vus.has(e); e = suivant[e]) { vus.add(e); poly.push(e); }
    resultat.push(poly);
  }
  return resultat;
}

// Découpe en éventail. On choisit le sommet de départ pour qu'aucune diagonale
// ne soit posée sur une face du cube (elle pourrait doubler celle du voisin).
function trianguler(poly) {
  const n = poly.length;
  for (let d = 0; d < n; d++) {
    const p = poly.map((_, k) => poly[(k + d) % n]);
    const diagonales = p.slice(2, n - 1);
    if (diagonales.some((e) => memeFace(p[0], e))) continue;
    return p.slice(1, n - 1).map((_, k) => [p[0], p[k + 1], p[k + 2]]);
  }
  throw new Error("polygone non triangulable : " + poly);
}

const TABLE = Array.from({ length: 256 }, (_, c) => polygones(c).flatMap(trianguler));

// Table façon Lorensen & Cline (1987) : au-delà de 4 sommets intérieurs, on
// réutilise le cas inverse (« configurations inverses », diapo 26) en retournant
// les triangles. Économe, mais incohérent sur les faces ambiguës : trous.
const TABLE_1987 = TABLE.map((t, c) =>
  nbInterieurs(c) > 4 ? TABLE[255 - c].map(([a, b, d]) => [a, d, b]) : t);

// Code 12 bits des arêtes coupées. Cours : codeAretes(8) = 100000001100 = 2060
const codeAretes = (config) =>
  ARETES.reduce((m, [a, b], e) =>
    ((config >> a) & 1) !== ((config >> b) & 1) ? m | (1 << e) : m, 0);

// ---------------------------------------------------------------------------
// Champ scalaire échantillonné : (nx+1)(ny+1)(nz+1) valeurs, pas régulier.
// ---------------------------------------------------------------------------
class Grille {
  constructor(nx, ny, nz, pas) {
    Object.assign(this, { nx, ny, nz, pas });
    this.sx = nx + 1;
    this.sxy = (nx + 1) * (ny + 1);
    this.v = new Float32Array(this.sxy * (nz + 1));
  }
  indice(i, j, k) { return i + j * this.sx + k * this.sxy; }
  remplir(f) {
    let n = 0;
    for (let k = 0; k <= this.nz; k++)
      for (let j = 0; j <= this.ny; j++)
        for (let i = 0; i <= this.nx; i++) this.v[n++] = f(i, j, k);
  }
  // valeur en un point quelconque (plus proche échantillon), vide hors de la grille
  lire(x, y, z) {
    const i = Math.round(x / this.pas), j = Math.round(y / this.pas), k = Math.round(z / this.pas);
    if (i < 0 || j < 0 || k < 0 || i > this.nx || j > this.ny || k > this.nz) return -1e9;
    return this.v[this.indice(i, j, k)];
  }
  // gradient du champ par différences centrées (Lorensen & Cline, 1987)
  gradient(n, sortie) {
    const { v, sx, sxy, nx, ny, nz } = this;
    const i = n % sx, j = Math.floor((n % sxy) / sx), k = Math.floor(n / sxy);
    sortie[0] = v[i < nx ? n + 1 : n] - v[i > 0 ? n - 1 : n];
    sortie[1] = v[j < ny ? n + sx : n] - v[j > 0 ? n - sx : n];
    sortie[2] = v[k < nz ? n + sxy : n] - v[k > 0 ? n - sxy : n];
  }
}

// ---------------------------------------------------------------------------
// L'algorithme. zone = [i0,j0,k0,i1,j1,k1] permet de ne traiter qu'un bloc.
// Retour : positions, normales, indices (3 par triangle), nombre de cubes actifs.
// ---------------------------------------------------------------------------
function marchingCubes(g, iso, { interpolation = true, table = TABLE, zone } = {}) {
  const [i0, j0, k0, i1, j1, k1] = zone || [0, 0, 0, g.nx, g.ny, g.nz];
  const { v, sx, sxy, pas } = g;
  const positions = [], normales = [], indices = [];
  let cubesActifs = 0;

  const decalage = SOMMETS.map(([x, y, z]) => x + y * sx + z * sxy);

  // Chaque arête de la grille appartient à 4 cubes au plus : on garde le sommet
  // déjà créé pour ne le calculer qu'une fois et obtenir un maillage connecté.
  const dejaCree = new Map();
  const g1 = [0, 0, 0], g2 = [0, 0, 0];

  function sommetSurArete(n, i, j, k, e) {
    const [a, b] = ARETES[e];
    const na = n + decalage[a], nb = n + decalage[b];
    const cle = Math.min(na, nb) * 3 + (e >= 8 ? 1 : e % 2 ? 2 : 0); // origine + axe
    let s = dejaCree.get(cle);
    if (s !== undefined) return s;

    // t = |v - v1| / |v2 - v1| : c'est la formule de la diapo 42
    const t = interpolation ? Math.abs(iso - v[na]) / Math.abs(v[nb] - v[na]) : 0.5;
    const A = SOMMETS[a], B = SOMMETS[b];
    positions.push(
      (i + A[0] * (1 - t) + B[0] * t) * pas,
      (j + A[1] * (1 - t) + B[1] * t) * pas,
      (k + A[2] * (1 - t) + B[2] * t) * pas);

    // normale = - gradient (le champ décroît vers l'extérieur), même interpolation
    g.gradient(na, g1);
    g.gradient(nb, g2);
    const x = -(g1[0] * (1 - t) + g2[0] * t);
    const y = -(g1[1] * (1 - t) + g2[1] * t);
    const z = -(g1[2] * (1 - t) + g2[2] * t);
    const l = Math.hypot(x, y, z) || 1;
    normales.push(x / l, y / l, z / l);

    s = positions.length / 3 - 1;
    dejaCree.set(cle, s);
    return s;
  }

  for (let k = k0; k < k1; k++)
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const n = i + j * sx + k * sxy;

        // 1. classer les 8 sommets -> 1 octet
        let config = 0;
        for (let s = 0; s < 8; s++) if (v[n + decalage[s]] >= iso) config |= 1 << s;
        if (config === 0 || config === 255) continue; // la surface ne passe pas ici
        cubesActifs++;

        // 2. lire la table, 3. interpoler les sommets, 4. émettre les triangles
        for (const [a, b, c] of table[config])
          indices.push(
            sommetSurArete(n, i, j, k, a),
            sommetSurArete(n, i, j, k, b),
            sommetSurArete(n, i, j, k, c));
      }
  return { positions, normales, indices, cubesActifs };
}

// Une surface fermée utilise chaque arête exactement 2 fois, dans des sens opposés.
// Renvoie le nombre d'arêtes orientées sans vis-à-vis (0 = aucun trou).
function aretesOuvertes({ positions, indices }) {
  const N = positions.length / 3, bilan = new Map();
  for (let t = 0; t < indices.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = indices[t + k], b = indices[t + ((k + 1) % 3)];
      const cle = Math.min(a, b) * N + Math.max(a, b);
      bilan.set(cle, (bilan.get(cle) || 0) + (a < b ? 1 : -1));
    }
  let ouvertes = 0;
  for (const s of bilan.values()) ouvertes += Math.abs(s);
  return ouvertes;
}
