/* MIASTO: plan ulic i budynków oraz zderzenia. Czyste liczby, bez grafiki (rysuje je js/efekty/miasto.js). Wszystko w metrach.
   Kwadrat 2500 x 2500 m na wprost pasa. Układ losuje T.los, więc u każdego wychodzi to samo miasto.
   Budynek składa się z części. Część to graniastosłup: środek x,z, połowy boków a (wzdłuż x) i b (wzdłuż z), od y0 do y1,
   c = ścięcie narożnika, t = o ile węższa jest góra (1 = prosta). Ten sam opis służy do rysowania i do zderzeń, więc zawsze się zgadzają. */
(function () {
  const L = globalThis.LOT, T = L.teren, los = T.los;
  const SX = 0, SZ = -5000, POL = 1250, ALEJA = 60, PETLA = { r: 800, pol: 50 };
  /* e = numer elewacji w modele/miasto.js: 0 granatowe szkło, 1 zielone szkło, 2 białe pasy, 3 ciemne biuro, 4 jasny kamień, 5 ceglane słupy, 6 beton, 7 biała siatka, 8 cegła, 9 ciemny kamień, 13 dach */
  const DACH = 13, SREDNIE = [2, 3, 4, 5, 6, 3, 2, 5, 0, 1], NISKIE = [8, 9, 8, 9, 6], NAJWYZSZE = [0, 7, 4, 1, 3, 1, 0, 4, 7, 3];
  const od = (n, k, a, b) => a + (b - a) * los(n, k);

  /* ---------- ulice: wzdłuż każdej osi lista ulic i kwartałów, symetria celowo złamana ---------- */
  function os(ziarno) {
    const ulice = [{ c: 0, jezdnia: 19, pol: ALEJA }], bloki = [];
    for (const zn of [-1, 1]) for (let p = ALEJA, n = 0; ; n++) {
      const w = od(n + (zn > 0 ? 50 : 0), ziarno, 100, 142), u = 2 * Math.round(od(n + (zn > 0 ? 50 : 0), ziarno + 1, 20, 30)); if (p + w > 1190) break;
      bloki.push({ a: zn * (p + w / 2) - w / 2, b: zn * (p + w / 2) + w / 2 }); ulice.push({ c: zn * (p + w + u / 2), jezdnia: u > 50 ? 15 : 7.5, pol: u / 2 }); p += w + u;
    }
    ulice.sort((a, b) => a.c - b.c); bloki.sort((a, b) => a.a - b.a); return { ulice, bloki };
  }
  const X = os(901), Z = os(911);

  /* brzeg miasta: dodatni w środku, zero na granicy; falujący i zaokrąglony, żeby z góry nie było widać kwadratu */
  const brzeg = (x, z) => { const q = Math.pow((x / 100) ** 4 + (z / 100) ** 4, .25) * 100; return 1150 + 80 * (2 * T.szum(x / 240 + 31, z / 240 + 77) - 1) - q; };

  /* ---------- budynki ---------- */
  const budynki = [], czesci = [], skwery = new Set(), ODCIEN = [[1, 1, 1], [.93, .96, 1], [1, .96, .90], [.90, .92, .94], [1, .93, .86], [.96, .98, .94]];
  const dodaj = (bud, x, z, a, b, y0, y1, r = {}) => { const p = { bud, x, z, a, b, y0, y1, c: 0, t: 1, e: bud.e, cienka: false, ...r }; bud.czesci.push(p); czesci.push(p); return p; };
  const nowy = (n, rodzaj, e) => { const b = { n, rodzaj, e, kolor: ODCIEN[Math.floor(los(n, 7) * ODCIEN.length)].map(q => q * od(n, 6, 1, 1.6)), czesci: [] }; budynki.push(b); return b; };
  const nadbudowka = (bud, n, x, z, a, b, y) => { const p = Math.min(a, b) * od(n, 21, .3, .5); dodaj(bud, x + (a - p) * od(n, 22, -.6, .6), z + (b - p) * od(n, 23, -.6, .6), p, p * od(n, 24, .6, 1), y, y + od(n, 25, 3.5, 7), { e: DACH }); };

  /* wieże i biurowce: h = wysokość całości, a i b = połowy działki */
  function wieza(n, x, z, a, b, h, ksztalt, e, najwyzsza) {
    const bud = nowy(n, 'wieza', e), s = Math.min(a, b), cokol = 11 + 3.7 * Math.floor(od(n, 9, 0, 3.99));
    const m = Math.min(s * .82, od(n, 10, 20, 27)), mx = Math.min(a * .9, m * od(n, 11, 1, 1.3)), mz = Math.min(b * .9, m * od(n, 12, .85, 1.1));
    if (ksztalt !== 1) dodaj(bud, x, z, Math.min(a, mx + 16), Math.min(b, mz + 16), 0, cokol, { e: los(n, 19) < .5 ? 4 : 9 });
    const y0 = ksztalt === 1 ? 0 : cokol; let dach;
    if (najwyzsza) {
      dodaj(bud, x, z, mx, mz, y0, h * .42, { c: 7 }); dodaj(bud, x + 2, z - 2, mx - 4, mz - 4, h * .42, h * .74, { c: 7 });
      const g = dodaj(bud, x + 4, z - 3, mx - 8, mz - 8, h * .74, h * .885, { c: 6, t: .72 }); dodaj(bud, g.x, g.z, 2.2, 2.2, g.y1, h, { t: .22, e: DACH, cienka: true }); return bud;
    }
    if (ksztalt === 0) dach = dodaj(bud, x, z, mx, mz, y0, h);                                                              /* wieża na cokole */
    else if (ksztalt === 1) {                                                                                              /* cofnięcia, z każdej strony inne */
      const k1 = od(n, 13, .38, .5), k2 = od(n, 14, .7, .82), d = od(n, 15, -3, 3); dodaj(bud, x, z, Math.min(a, mx + 8), Math.min(b, mz + 8), 0, h * k1); dodaj(bud, x + d, z, mx, mz, h * k1, h * k2); dach = dodaj(bud, x + d, z + d, mx - 6, mz - 6, h * k2, h);
    } else if (ksztalt === 2) dach = dodaj(bud, x, z, mx, mz, y0, h, { c: s * od(n, 13, .22, .36) });                         /* ścięte narożniki */
    else if (ksztalt === 3) dach = dodaj(bud, x, z, mx + 3, mz + 3, y0, h, { t: od(n, 13, .6, .74), c: 3 });                  /* zwężana ku górze */
    else {                                                                                                                /* dwie zrośnięte bryły różnej wysokości */
      const w = mx * od(n, 13, .45, .6), zn = los(n, 14) < .5 ? -1 : 1; dodaj(bud, x + zn * w, z + 2, mx - w, mz - 4, y0, h * od(n, 15, .62, .8)); dach = dodaj(bud, x - zn * (mx - w), z, w, mz, y0, h);
    }
    const q = dach.t; nadbudowka(bud, n, dach.x, dach.z, dach.a * q * .8, dach.b * q * .8, h - 5.5); return bud;
  }
  /* niska zabudowa: blok, litera L, litera U */
  function niski(n, x, z, a, b, h) {
    const bud = nowy(n, 'niski', NISKIE[Math.floor(los(n, 8) * NISKIE.length)]), l = los(n, 16), g = Math.min(8.5, Math.min(a, b) * .55), sx = los(n, 17) < .5 ? -1 : 1, sz = los(n, 18) < .5 ? -1 : 1;
    if (Math.min(a, b) < 15 || l < .4) { const p = dodaj(bud, x, z, a, Math.min(b, 17), 0, h); if (h > 18) nadbudowka(bud, n, x, z, p.a, p.b, h - .5); }
    else {
      dodaj(bud, x, z + sz * (b - g), a, g, 0, h); dodaj(bud, x + sx * (a - g), z - sz * g, g, b - g, 0, l < .7 ? h : h - 3.6 * Math.floor(od(n, 19, 0, 2.9)));
      if (l >= .7) dodaj(bud, x - sx * (a - g), z - sz * g, g, b - g, 0, h);
    }
    return bud;
  }

  /* prostokąt nie wchodzi na pętlę i nie wystaje za brzeg miasta */
  function wolny(x, z, a, b) {
    const dx = Math.abs(x), dz = Math.abs(z), min = Math.hypot(Math.max(0, dx - a), Math.max(0, dz - b)), max = Math.hypot(dx + a, dz + b);
    if (max > PETLA.r - PETLA.pol - 2 && min < PETLA.r + PETLA.pol + 2) return false;
    for (const i of [-1, 1]) for (const j of [-1, 1]) if (brzeg(x + i * a, z + j * b) < 25) return false; return true;
  }
  function dopasuj(x, z, a, b, min) {
    for (const k of [1, .85, .7, .56]) for (const [i, j] of k === 1 ? [[0, 0]] : [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = [x + i * a * (1 - k), z + j * b * (1 - k), a * k, b * k]; if (Math.min(p[2], p[3]) >= min && wolny(...p)) return p; }
    return null;
  }
  {
    const kwartaly = []; X.bloki.forEach((bx, i) => Z.bloki.forEach((bz, j) => { const x = (bx.a + bx.b) / 2, z = (bz.a + bz.b) / 2; kwartaly.push({ i, j, n: i * 40 + j, x, z, a: (bx.b - bx.a) / 2 - 5, b: (bz.b - bz.a) / 2 - 5, r: Math.hypot(x, z) }); }));
    /* dziesięć najwyższych: kwartały najbliżej środka, z losową poprawką; każda innej wysokości, sąsiednie w innym kształcie */
    const centrum = [...kwartaly].sort((p, q) => p.r + 170 * los(p.n, 31) - q.r - 170 * los(q.n, 31)).slice(0, 10), wys = [300, 258, 222, 249, 231, 266, 226, 240, 253, 235], ksz = [0, 2, 1, 3, 4, 2, 0, 1, 3, 2];
    for (const k of kwartaly) {
      const c = centrum.indexOf(k), n = k.n * 10;
      if (c >= 0) { wieza(n, k.x, k.z, k.a, k.b, wys[c], ksz[c], NAJWYZSZE[c], c === 0); continue; }
      if (los(k.n, 32) < .07 && k.r > 300) { skwery.add(k.i + ',' + k.j); continue; }
      let ile = 0;
      if (k.r < 760) {
        const dwa = los(k.n, 33) < .75, wx = k.a >= k.b, h = m => Math.round((180 - 100 * T.gladko(260, 760, k.r) * od(m, 34, .55, 1) - 30 * los(m, 35)) / 3.7) * 3.7;
        for (const s of dwa ? [-1, 1] : [0]) { const p = dopasuj(k.x + (wx ? s * (k.a / 2 + 4) : 0), k.z + (wx ? 0 : s * (k.b / 2 + 4)), dwa && wx ? k.a / 2 - 4 : k.a, dwa && !wx ? k.b / 2 - 4 : k.b, 13); if (p) { wieza(n + s + 1, ...p, Math.max(80, Math.min(180, h(n + s + 1))), Math.floor(los(n + s + 1, 36) * 5), SREDNIE[Math.floor(los(n + s + 1, 8) * SREDNIE.length)]); ile++; } }
      } else {
        const h = m => 3.6 * Math.round(od(m, 34, 15, k.z > 1000 ? 26 : k.r > 1050 ? 34 : 50) / 3.6), cztery = los(k.n, 33) < .55;
        for (const [i, j] of cztery ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[0, -1], [0, 1]]) { const m = n + (i + 1) + (j + 1) * 3 / 2; if (los(m, 37) < .06) continue; const p = dopasuj(k.x + i * (k.a / 2 + 3.5), k.z + j * (k.b / 2 + 3.5), cztery ? k.a / 2 - 3.5 : k.a, k.b / 2 - 3.5, 10); if (p) { niski(m, ...p, h(m)); ile++; } }
      }
      if (!ile) skwery.add(k.i + ',' + k.j);
    }
    for (const b of budynki) { b.min = [1e9, 1e9]; b.max = [-1e9, -1e9]; b.h = 0; for (const p of b.czesci) { p.x += SX; p.z += SZ; b.min[0] = Math.min(b.min[0], p.x - p.a); b.max[0] = Math.max(b.max[0], p.x + p.a); b.min[1] = Math.min(b.min[1], p.z - p.b); b.max[1] = Math.max(b.max[1], p.z + p.b); b.h = Math.max(b.h, p.y1); } }
  }

  /* ---------- zderzenia: kratka 50 m, w każdej lista części, które o nią zahaczają ---------- */
  const KR = 50, KN = 2 * POL / KR, kratka = Array.from({ length: KN * KN }, () => []), ZAP = 3;   /* zapas dla pytań „czy jest bliżej niż” */
  for (const p of czesci) for (let j = Math.floor((p.z - p.b - ZAP - SZ + POL) / KR); j <= (p.z + p.b + ZAP - SZ + POL) / KR; j++) for (let i = Math.floor((p.x - p.a - ZAP - SX + POL) / KR); i <= (p.x + p.a + ZAP - SX + POL) / KR; i++) kratka[j * KN + i].push(p);
  let wl = false; const pomijane = new Set();
  /* część, w której leży punkt (powiększona o zapas), albo null */
  function trafia(x, y, z, zapas = 0) {
    const i = Math.floor((x - SX + POL) / KR), j = Math.floor((z - SZ + POL) / KR); if (y > 301 + zapas || i < 0 || j < 0 || i >= KN || j >= KN) return null;
    for (const p of kratka[j * KN + i]) {
      if (y >= p.y1 + zapas || p.y0 && y < p.y0 - zapas) continue; const k = p.t === 1 ? 1 : 1 + (p.t - 1) * Math.min(1, Math.max(0, (y - p.y0) / (p.y1 - p.y0))), dx = Math.abs(x - p.x), dz = Math.abs(z - p.z);
      if (dx < p.a * k + zapas && dz < p.b * k + zapas && dx + dz < (p.a + p.b - p.c) * k + zapas * 1.4142 && !pomijane.has(p.bud)) return p;
    }
    return null;
  }
  const dawna = T.przeszkoda, wKwadracie = (x, z, m = 0) => Math.abs(x - SX) < POL + m && Math.abs(z - SZ) < POL + m;
  T.przeszkoda = (x, y, z) => wl && wKwadracie(x, z, 4) ? trafia(x, y, z) ? 'budynek' : null : dawna(x, y, z);

  /* iglica jest cieńsza niż odstęp między punktami, którymi samolot sprawdza zderzenia, dlatego ma własne, gęste sprawdzenie skrzydeł i kadłuba */
  const cienkie = czesci.filter(p => p.cienka), obrys = [], v = new THREE.Vector3();
  for (let x = -4.9; x < 5; x += .98) obrys.push([x, .6 + Math.abs(x) * .4], [x, 2.6]); for (let z = -7.8; z < 7; z += 1.4) obrys.push([0, z]);
  function iglica(s, dt) {
    if (!wl) return false;
    for (const p of cienkie) {
      if (pomijane.has(p.bud) || Math.abs(s.p.x - p.x) > 12 || Math.abs(s.p.z - p.z) > 12 || s.p.y > p.y1 + 9 || s.p.y < p.y0 - 9) continue;
      for (const [x, z] of obrys) for (const c of [0, .5]) { v.set(x, 0, z).applyQuaternion(s.q).add(s.p).addScaledVector(s.v, -dt * c); const k = p.a * (1 + (p.t - 1) * (v.y - p.y0) / (p.y1 - p.y0)) + .15; if (v.y > p.y0 && v.y < p.y1 && Math.abs(v.x - p.x) < k && Math.abs(v.z - p.z) < k) return true; }
    }
    return false;
  }

  for (const t of T.drzewa) if (wKwadracie(t.x, t.z)) t.miasto = true;   /* tych drzew nie ma, gdy stoi miasto */
  const zbior = [];   /* kto rysuje drzewa, dopisuje tu funkcję, która je chowa i oddaje */
  const M = T.miasto = {
    SX, SZ, POL, PETLA, X, Z, brzeg, budynki, czesci, skwery, trafia, iglica, wKwadracie, get wl() { return wl; },
    drzewa(f) { zbior.push(f); if (wl) f(true); },
    /* budynek, w którym samolot właśnie jest, nie działa, dopóki z niego nie wyleci */
    wlacz(tak, p) { wl = tak; pomijane.clear(); if (tak && p) for (const b of budynki) if (M.przy(b, p, 14)) pomijane.add(b); for (const f of zbior) f(tak); },
    przy: (b, p, m) => p.y < b.h + m && p.x > b.min[0] - m && p.x < b.max[0] + m && p.z > b.min[1] - m && p.z < b.max[1] + m,
    pilnuj(p) { for (const b of pomijane) if (!M.przy(b, p, 16)) pomijane.delete(b); },
    pomijane,
  };
})();
