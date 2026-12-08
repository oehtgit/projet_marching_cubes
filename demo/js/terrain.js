// LE CHAMP SCALAIRE DU TERRAIN : f(x,y,z) >= c  ->  roche,  f < c  ->  air

// Bruit de gradient de Perlin (version 2002), avec permutation tirée d'une graine.
function creerBruit(graine) {
  const p = Array.from({ length: 256 }, (_, i) => i);
  let s = graine * 2654435761 >>> 0 || 1;
  const alea = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 255; i > 0; i--) { const j = Math.floor(alea() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const P = new Uint8Array(512).map((_, i) => p[i & 255]);
  const lisser = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const mix = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  };
  return (x, y, z) => {
    const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
    const X = fx & 255, Y = fy & 255, Z = fz & 255;
    x -= fx; y -= fy; z -= fz;
    const u = lisser(x), v = lisser(y), w = lisser(z);
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z;
    const B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    return mix(
      mix(mix(grad(P[AA], x, y, z), grad(P[BA], x - 1, y, z), u),
          mix(grad(P[AB], x, y - 1, z), grad(P[BB], x - 1, y - 1, z), u), v),
      mix(mix(grad(P[AA + 1], x, y, z - 1), grad(P[BA + 1], x - 1, y, z - 1), u),
          mix(grad(P[AB + 1], x, y - 1, z - 1), grad(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };
}

// Somme fractale (fBm) : à chaque octave, fréquence x2 et amplitude /2.
// C'est l'auto-similarité des fractales (cours, diapo 9).
function fbm(bruit, x, y, z, octaves) {
  let somme = 0, amplitude = 1;
  for (let o = 0; o < octaves; o++) {
    somme += amplitude * bruit(x, y, z);
    x = x * 2 + 17.3; y = y * 2 + 5.7; z = z * 2 + 31.1;
    amplitude /= 2;
  }
  return somme;
}

const MONDE = [96, 48, 96]; // dimensions du terrain, en unités

function creerTerrain({ graine = 31, octaves = 5, relief = 22, bruit3D = 0, grottes = 0 } = {}) {
  const bruit = creerBruit(graine);
  const hauteur = (x, z) => 20 + relief * fbm(bruit, x / 42, 0.5, z / 42, octaves);
  function densite(x, y, z, h = hauteur(x, z)) {
    let f = h - y;                                          // 1. relief : > 0 sous le sol
    if (bruit3D) f += bruit3D * fbm(bruit, x / 24, y / 18 + 40, z / 24, 3); // 2. surplombs
    if (grottes) {                                          // 3. galeries
      // a = 0 et b = 0 sont deux isosurfaces ; elles se croisent le long de
      // courbes, autour desquelles on creuse un tube.
      const a = bruit(x / 22, y / 15 + 80, z / 22), b = bruit(x / 22, y / 15 + 120, z / 22);
      f = Math.min(f, 40 * (Math.hypot(a, b) - grottes) + 3 * Math.max(0, 8 - y)); // pas de galerie au ras du fond
    }
    return f;
  }
  return { hauteur, densite };
}

// Échantillonne le terrain. Les bords sont taillés net par une intersection avec
// une boîte : intersection de deux solides = min des deux champs.
// coupe (0 à 0.9) enlève la partie avant du bloc pour montrer l'intérieur.
function echantillonner(g, terrain, coupe = 0) {
  const { nx, ny, nz, pas } = g;
  const H = new Float32Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++)
    for (let i = 0; i <= nx; i++) H[i + k * (nx + 1)] = terrain.hauteur(i * pas, k * pas);
  const kMax = Math.round(nz * (1 - coupe));
  g.remplir((i, j, k) => {
    const boite = 1000 * (Math.min(i, j, k, nx - i, ny - j, kMax - k) - 0.5);
    return Math.min(boite, terrain.densite(i * pas, j * pas, k * pas, H[i + k * (nx + 1)]));
  });
}

// Surface de la diapo 43 : (3x)^4+(3y)^4+(3z)^4 - 45x²-45y²-45z² = k
// Intérieur = valeurs <= k, d'où le signe moins. Centrée sur k = -10.
function echantillonnerSurfaceDuCours(g) {
  const { nx, ny, nz, pas } = g, t = (u) => { u *= u; return 81 * u * u - 45 * u; };
  const e = 1 / 22;
  g.remplir((i, j, k) => {
    const boite = Math.min(i, j, k, nx - i, ny - j, nz - k) < 1 ? -1e3 : 1e9;
    return Math.min(boite, -10 -
      (t((i * pas - MONDE[0] / 2) * e) + t((j * pas - MONDE[1] / 2) * e) + t((k * pas - MONDE[2] / 2) * e)));
  });
}

// Creuser (force < 0) ou ajouter (force > 0) : on modifie le CHAMP, jamais le
// maillage. Renvoie la zone d'échantillons modifiée.
function sculpter(g, [x, y, z], rayon, force) {
  const { pas, nx, ny, nz } = g;
  const borne = (c, n) => [Math.max(1, Math.floor((c - rayon) / pas)), Math.min(n - 1, Math.ceil((c + rayon) / pas))];
  const [i0, i1] = borne(x, nx), [j0, j1] = borne(y, ny), [k0, k1] = borne(z, nz);
  for (let k = k0; k <= k1; k++)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(i * pas - x, j * pas - y, k * pas - z);
        if (d < rayon) g.v[g.indice(i, j, k)] += force * (1 - d / rayon);
      }
  return [i0, j0, k0, i1, j1, k1];
}
