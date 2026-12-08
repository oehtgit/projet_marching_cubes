// MARCHING SQUARES (cours, diapos 17 à 23)
//
//   v0 --e0-- v1      config sommets = v3 v2 v1 v0   (4 bits, 16 cas)
//   |         |       config arêtes  = e3 e2 e1 e0
//   e3        e1
//   |         |       Un sommet est INTÉRIEUR (noir) si sa valeur >= isovaleur.
//   v3 --e2-- v2

// TABLE_2D[config] = liste de segments, chaque segment = les 2 arêtes à relier.
// Cas du cours : TABLE_2D[4] = e1-e2 (code 0110 = 6)
//                TABLE_2D[5] = e0-e1 (0011 = 3) et e2-e3 (1100 = 12)
const TABLE_2D = [
  [],               // 0000
  [[3, 0]],         // 0001
  [[0, 1]],         // 0010
  [[3, 1]],         // 0011
  [[1, 2]],         // 0100
  [[0, 1], [2, 3]], // 0101 ambigu : on relie les deux sommets intérieurs
  [[0, 2]],         // 0110
  [[3, 2]],         // 0111
  [[2, 3]],         // 1000
  [[2, 0]],         // 1001
  [[3, 0], [1, 2]], // 1010 ambigu : on relie les deux sommets intérieurs
  [[2, 1]],         // 1011
  [[1, 3]],         // 1100
  [[1, 0]],         // 1101
  [[0, 3]],         // 1110
  [],               // 1111
];

// L'autre choix possible pour les deux cas ambigus : séparer les intérieurs.
const AMBIGUS_SEPARES = { 5: [[3, 0], [1, 2]], 10: [[0, 1], [2, 3]] };

const ARETES_2D = [[0, 1], [1, 2], [2, 3], [3, 0]];

// Cours, diapo 23 : P = P1 |v - v2| / |v2 - v1|  +  P2 |v - v1| / |v2 - v1|
function interpoler(P1, v1, P2, v2, v) {
  const a = Math.abs(v - v2) / Math.abs(v2 - v1);
  const b = Math.abs(v - v1) / Math.abs(v2 - v1);
  return P1.map((_, k) => P1[k] * a + P2[k] * b);
}

// grille[ligne][colonne] -> liste de segments [[x,y],[x,y]]
function marchingSquares(grille, iso, { interpolation = true, separer = false } = {}) {
  const segments = [];
  for (let j = 0; j + 1 < grille.length; j++) {
    for (let i = 0; i + 1 < grille[0].length; i++) {
      const P = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const v = P.map(([x, y]) => grille[y][x]);

      // 1. classer les 4 sommets et former l'indice
      let config = 0;
      for (let k = 0; k < 4; k++) if (v[k] >= iso) config |= 1 << k;

      // 2. lire la table
      const cas = (separer && AMBIGUS_SEPARES[config]) || TABLE_2D[config];

      // 3. placer les points sur les arêtes coupées
      const point = (e) => {
        const [a, b] = ARETES_2D[e];
        return interpolation
          ? interpoler(P[a], v[a], P[b], v[b], iso)
          : [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2];
      };
      for (const [e, f] of cas) segments.push([point(e), point(f)]);
    }
  }
  return segments;
}
