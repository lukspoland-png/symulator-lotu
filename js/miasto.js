/* MIASTO: plan ulic i budynków oraz zderzenia. Czyste liczby, bez grafiki (rysuje je js/efekty/miasto.js). Wszystko w metrach.
   Kwadrat 2500 x 2500 m na wprost pasa, środek w SX, SZ. Układ losuje T.los, więc u każdego wychodzi to samo miasto.
   Budynek składa się z części. Część to graniastosłup: środek x,z, połowy boków a (wzdłuż x) i b (wzdłuż z), od y0 do y1,
   c = ścięcie narożnika, t = o ile węższa jest góra (1 = prosta). Ten sam opis służy do rysowania i do zderzeń, więc zawsze się zgadzają. */
(function () {
  const L = globalThis.LOT, T = L.teren, los = T.los;
  const SX = 0, SZ = -5000, POL = 1250;
  /* ---------- grafiki: jeden wiersz = jedna warstwa w modele/miasto.js, w tej samej kolejności. Podmiana elewacji to nowa grafika i nowy wiersz, bez zmian w kodzie ----------
     szer i wys = rozmiar kafla w metrach, pieter i kolumn = ile ich jest na kaflu, przesuw = kolejne kafle w pionie przesuwają się o losowe kolumny (nie tam, gdzie piony mają iść równo),
     jasno = mnożnik koloru, odbicie = jak mocno szyby odbijają świat z gry (zdjęcia mają już własne odbicia), tafla = 1: szyby bez zdjęcia, samo odbicie */
  const WARSTWY = [
    { nazwa: '21-szklo-braz', szer: 42.1, wys: 43.2, pieter: 12, kolumn: 22, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '22-kurtyna', szer: 38.7, wys: 40.8, pieter: 12, kolumn: 26, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '23-braz-lustro', szer: 28.94, wys: 36.0, pieter: 10, kolumn: 7, przesuw: 0, jasno: 1, odbicie: .3 },
    { nazwa: '24-beton-slupy', szer: 37.06, wys: 38.4, pieter: 12, kolumn: 8, przesuw: 0, jasno: 1, odbicie: .3 },
    { nazwa: '25-kratka', szer: 39.82, wys: 42.0, pieter: 12, kolumn: 14, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '26-ciemne-pasy', szer: 39.57, wys: 42.0, pieter: 12, kolumn: 25, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '27-balkony-beton', szer: 37.31, wys: 37.2, pieter: 12, kolumn: 4, przesuw: 0, jasno: 1, odbicie: .3 },
    { nazwa: '28-pasy-beton', szer: 38.43, wys: 42.0, pieter: 12, kolumn: 7, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '29-kamien-biuro', szer: 37.52, wys: 37.0, pieter: 10, kolumn: 6, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '30-biale-pasy-foto', szer: 37.53, wys: 35.0, pieter: 10, kolumn: 5, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '31-cegla-pasy', szer: 38.01, wys: 36.0, pieter: 10, kolumn: 9, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '32-szara-cegla', szer: 36.8, wys: 36.0, pieter: 9, kolumn: 6, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '33-blok-balkony', szer: 37.45, wys: 33.6, pieter: 12, kolumn: 4, przesuw: 0, jasno: 1, odbicie: .3 },
    { nazwa: '34-kamienica-jasna', szer: 34.97, wys: 32.0, pieter: 8, kolumn: 8, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '35-kamienica-cegla', szer: 37.19, wys: 36.0, pieter: 10, kolumn: 9, przesuw: 1, jasno: 1, odbicie: .3 },
    { nazwa: '01-szklo-granat', szer: 38, wys: 38, pieter: 10, kolumn: 16, przesuw: 1, jasno: 1.5, odbicie: 1, tafla: 1 },
    { nazwa: '03-biale-pasy', szer: 30.4, wys: 30.4, pieter: 8, kolumn: 14, przesuw: 1, jasno: .62, odbicie: 1, tafla: 1 },
    { nazwa: '14-dach', szer: 36, wys: 36, jasno: 2.1 },
  ];
  /* które elewacje gdzie stoją: numery z początku nazwy */
  const nrE = l => l.split(' ').map(k => WARSTWY.findIndex(w => w.nazwa.startsWith(k + '-'))), DACH = WARSTWY.findIndex(w => w.nazwa.endsWith('dach'));
  const NAJWYZSZE = nrE('01 21 22 23 26 03 24 21 22 25'), SREDNIE = nrE('21 22 24 25 26 24 25 22 26 03'), BIUROWCE = nrE('28 29 31 30 32 33 29 26'), NISKIE = nrE('34 35 31 33 34 35 29 32'), COKOLY = nrE('29 32 30 34'), RZADKIE = nrE('27')[0];
  /* dwie warstwy rysowane przy wczytywaniu, bez pliku: witryny parteru (kafel 12 x 5 m) i żaluzje (kafel 2,8 m) na piętra techniczne i urządzenia */
  const PARTER = WARSTWY.length, ZALUZJE = PARTER + 1, MUREK = 1.1;
  const od = (n, k, a, b) => a + (b - a) * los(n, k), hyp = Math.hypot;

  /* brzeg miasta: dodatni w środku, zero na granicy; nierówny, żeby z góry nie było widać kwadratu ani koła */
  const brzeg = (x, z) => Math.min(1235 - Math.max(Math.abs(x), Math.abs(z)), 1050 + 190 * (2 * T.szum(x / 360 + 31, z / 360 + 77) - 1) + 80 * (2 * T.szum(x / 110 + 5, z / 110 + 9) - 1) - (Math.abs(x) ** 2.5 + Math.abs(z) ** 2.5) ** .4);

  /* ---------- ulice i kwartały: ćwiartki między dwiema alejami dzielone na coraz mniejsze prostokąty, w losowych miejscach, więc ulice się mijają ----------
     ulica: środek x,z, kierunek kx,kz, dl = połowa długości, jezdnia = połowa jezdni, pol = połowa od ściany do ściany, zielen = połowa pasa pośrodku, pasy = pasów w jedną stronę */
  const ulice = [], bloki = [];
  const ulica = (x0, z0, x1, z1, w) => { const l = hyp(x1 - x0, z1 - z0); ulice.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, kx: (x1 - x0) / l, kz: (z1 - z0) / l, dl: l / 2, zielen: 0, ...w }); };
  const ALEJA = { jezdnia: 21.6, pol: 40, zielen: 6, pasy: 4 }, POPRZECZNA = { jezdnia: 19.6, pol: 35, zielen: 4, pasy: 4 };
  const zwykla = s => s > 26 ? { jezdnia: 8.8, pol: s / 2, pasy: 2 } : { jezdnia: 5.5, pol: s / 2, pasy: 1 };
  ulica(0, -1250, 0, 1250, ALEJA); ulica(-1250, 0, 1250, 0, POPRZECZNA);
  const PARKI = [[-430, -300], [520, 330], [-560, 560]], PLAC = [285, 170];
  let nrBloku = 0;
  /* g = jak daleko ulica może wejść z każdej strony (do środka sąsiedniej), żeby skrzyżowania były pełne */
  function dziel(x0, z0, x1, z1, n, g) {
    const w = x1 - x0, d = z1 - z0, X = (x0 + x1) / 2, Z = (z0 + z1) / 2, r = hyp(X, Z), ma = Math.max(w, d), mi = Math.min(w, d), w_ = ([x, z]) => x > x0 && x < x1 && z > z0 && z < z1;
    const park = PARKI.some(w_), plac = w_(PLAC);
    if (ma <= (park ? 270 : r < 600 ? 150 : 185) && mi <= (park ? 200 : r < 600 ? 112 : 132)) { bloki.push({ n: ++nrBloku, x: X, z: Z, r, rog: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], prosty: true, rodzaj: park ? 'park' : plac ? 'plac' : '' }); return; }
    const s = ma > 420 ? 28 : 2 * Math.round(od(n, 1, 10, 13)), u = zwykla(s), k = od(n, 2, .36, .64);
    if (w >= d) { const c = x0 + s / 2 + (w - s) * k; ulica(c, z0 - g[1], c, z1 + g[3], u); dziel(x0, z0, c - s / 2, z1, n * 2 + 1, [g[0], g[1], u.pol, g[3]]); dziel(c + s / 2, z0, x1, z1, n * 2 + 2, [u.pol, g[1], g[2], g[3]]); }
    else { const c = z0 + s / 2 + (d - s) * k; ulica(x0 - g[0], c, x1 + g[2], c, u); dziel(x0, z0, x1, c - s / 2, n * 2 + 1, [g[0], g[1], g[2], u.pol]); dziel(x0, c + s / 2, x1, z1, n * 2 + 2, [g[0], u.pol, g[2], g[3]]); }
  }
  const gx = ALEJA.pol - ALEJA.zielen - .5, gz = POPRZECZNA.pol - POPRZECZNA.zielen - .5;
  dziel(40, 35, 1240, 1240, 11, [gx, gz, 0, 0]); dziel(-1240, 35, -40, 1240, 5021, [0, gz, gx, 0]); dziel(40, -1240, 1240, -35, 9043, [gx, 0, 0, gz]); dziel(-1240, -1240, -40, -35, 14087, [0, 0, gx, gz]);
  /* jedna ukośna ulica: przecina kwartały, a reszty kwartałów zostają trójkątami i trapezami */
  {
    const U = { x: 300, z: -20, kat: .74, pol: 13 }, kx = Math.cos(U.kat), kz = -Math.sin(U.kat); ulica(U.x, U.z, U.x + kx * 1150, U.z + kz * 1150, { ...zwykla(26), pol: 13 });
    const utnij = (w, zn) => { const f = ([x, z]) => zn * ((x - U.x) * -kz + (z - U.z) * kx) - U.pol, o = []; w.forEach((p, i) => { const q = w[(i + 1) % w.length], a = f(p), b = f(q); if (a >= 0) o.push(p); if (a * b < 0) { const t = a / (a - b); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); return o; };
    const pole = w => Math.abs(w.reduce((s, p, i) => { const q = w[(i + 1) % w.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    for (const b of bloki.splice(0)) { const c = [1, -1].map(zn => utnij(b.rog, zn)); if (b.z > -36 || b.x < 0 || c.some(w => w.length === 4 && Math.abs(pole(w) - pole(b.rog)) < 1)) bloki.push(b); else c.forEach((w, i) => { if (w.length > 2 && pole(w) > 350) bloki.push({ ...b, n: b.n + 500 + i * 500, rog: w, prosty: false, x: w.reduce((s, p) => s + p[0], 0) / w.length, z: w.reduce((s, p) => s + p[1], 0) / w.length }); }); }
  }
  for (let i = ulice.length - 1; i > 1; i--) { const u = ulice[i]; let w = false; for (let s = -u.dl; s <= u.dl; s += 20) if (brzeg(u.x + u.kx * s, u.z + u.kz * s) > -20) w = true; if (!w) ulice.splice(i, 1); }
  /* odległość od najbliższej jezdni (ujemna na jezdni), bez ulicy pominietej */
  const odJezdni = (x, z, bez) => { let m = 1e9; for (const u of ulice) { if (u === bez) continue; const dx = x - u.x, dz = z - u.z; m = Math.min(m, Math.max(Math.abs(dz * u.kx - dx * u.kz) - u.jezdnia, Math.abs(dx * u.kx + dz * u.kz) - u.dl)); } return m; };

  /* ---------- budynki ---------- */
  const budynki = [], czesci = [], ODCIEN = [[1, 1, 1], [.95, .97, 1], [1, .97, .92], [.93, .93, .94], [1, .95, .89], [.97, .98, 1]];
  /* część: o = obrót (0 prawie wszędzie, inny tylko przy ukośnej ulicy); x,z to środek, a i b połowy boków w obróconym układzie */
  const dodaj = (bud, x, z, a, b, y0, y1, r = {}) => { const p = { bud, x, z, a, b, y0, y1, c: 0, t: 1, o: bud.o || 0, e: bud.e, cienka: false, ...r }; p.kx = Math.cos(p.o); p.kz = Math.sin(p.o); bud.czesci.push(p); czesci.push(p); return p; };
  const nowy = (n, rodzaj, e, o = 0) => { const b = { n, rodzaj, e, o, kolor: ODCIEN[Math.floor(los(n, 7) * ODCIEN.length)].map(q => q * od(n, 6, .85, 1.2)), czesci: [] }; budynki.push(b); return b; };
  /* szyby wind i maszynownie: na dużym dachu dwie do czterech mniejszych, każda w innych proporcjach */
  const nadbudowka = (bud, n, x, z, a, b, y) => {
    const ile = a * b > 330 ? 2 + Math.floor(los(n, 20) * 3) : 1, wzdluz = a >= b, L = Math.max(a, b), S = Math.min(a, b);
    for (let i = 0; i < ile; i++) { const k = i * 6 + 700, p = Math.min(L / ile * .8, L * od(n, k, .16, .42)), q = S * od(n, k + 1, .18, ile > 1 ? .42 : .55), u = (i + .5) / ile * 2 * L - L + (L / ile - p) * od(n, k + 2, -.8, .8), v = (S - q) * od(n, k + 3, -.75, .75); dodaj(bud, x + (wzdluz ? u : v), z + (wzdluz ? v : u), wzdluz ? p : q, wzdluz ? q : p, y, y + od(n, k + 4, 2.6, 6.2), { e: DACH }); }
  };
  /* czy dwa obrócone prostokąty zachodzą na siebie (z odstępem m) */
  const zachodza = (p, q, m) => { const dx = q.x - p.x, dz = q.z - p.z; for (const w of [p, q]) for (const [ux, uz] of [[w.kx, w.kz], [-w.kz, w.kx]]) { const r = s => s.a * Math.abs(s.kx * ux + s.kz * uz) + s.b * Math.abs(-s.kz * ux + s.kx * uz); if (Math.abs(dx * ux + dz * uz) >= r(p) + r(q) + m) return false; } return true; };

  /* wieże i biurowce: podium wypełnia całą działkę aż do chodnika, h = wysokość całości, a i b = połowy działki */
  function wieza(n, x, z, a, b, h, ksztalt, e, najwyzsza) {
    const bud = nowy(n, 'wieza', e), s = Math.min(a, b), cokol = 11 + 3.7 * Math.floor(od(n, 9, 0, 3.99));
    const m = Math.min(s * .86, od(n, 10, 19, 26)), mx = Math.min(a * .92, m * od(n, 11, 1, 1.35)), mz = Math.min(b * .92, m * od(n, 12, .85, 1.15));
    dodaj(bud, x, z, a, b, 0, cokol, { e: COKOLY[Math.floor(los(n, 19) * COKOLY.length)] });
    /* wieża stoi przy jednej z ulic, nie zawsze na środku podium */
    x += (a - mx - 3) * od(n, 40, -.8, .8); z += (b - mz - 3) * od(n, 41, -.8, .8); const y0 = cokol; let dach;
    if (najwyzsza) {
      dodaj(bud, x, z, mx, mz, y0, h * .42, { c: 7 }); dodaj(bud, x + 1, z - 1, mx - 4, mz - 4, h * .42, h * .74, { c: 6 });
      const g = dodaj(bud, x + 1.5, z - 1.5, mx - 7.5, mz - 7.5, h * .74, h * .885, { c: 4, t: .72 }); dodaj(bud, g.x, g.z, 2.2, 2.2, g.y1, h, { t: .22, e: DACH, cienka: true }); return bud;
    }
    if (ksztalt === 0) dach = dodaj(bud, x, z, mx, mz, y0, h);
    else if (ksztalt === 1) {                                                                                              /* cofnięcia, z każdej strony inne */
      const k1 = od(n, 13, .4, .52), k2 = od(n, 14, .7, .82), d = od(n, 15, -2, 2); dodaj(bud, x, z, mx, mz, y0, h * k1); dodaj(bud, x + d, z, mx - 3, mz - 3, h * k1, h * k2); dach = dodaj(bud, x + d, z + d, mx - 6.5, mz - 6.5, h * k2, h);
    } else if (ksztalt === 2) dach = dodaj(bud, x, z, mx, mz, y0, h, { c: m * od(n, 13, .22, .36) });                         /* ścięte narożniki */
    else if (ksztalt === 3) dach = dodaj(bud, x, z, mx, mz, y0, h, { t: od(n, 13, .66, .8), c: 3 });                          /* zwężana ku górze */
    else {                                                                                                                /* dwie zrośnięte bryły różnej wysokości */
      const w = mx * od(n, 13, .45, .6), zn = los(n, 14) < .5 ? -1 : 1; dodaj(bud, x + zn * w, z + 1, mx - w, mz - 3, y0, h * od(n, 15, .62, .8)); dach = dodaj(bud, x - zn * (mx - w), z, w, mz, y0, h);
    }
    const q = dach.t; nadbudowka(bud, n, dach.x, dach.z, dach.a * q * .8, dach.b * q * .8, h - 1.5); return bud;
  }
  /* kamienica lub biurowiec bez wieży na działce w centrum: niski środek i skrzydła przy ulicach (sx, sz = strony, po których są ulice) */
  function sredni(n, x, z, a, b, h, sx, sz) {
    const bud = nowy(n, 'sredni', BIUROWCE[Math.floor(los(n, 8) * BIUROWCE.length)]), g = Math.min(9, a * .7, b * .7), h2 = h - 3.7 * Math.floor(od(n, 16, 0, 5));
    dodaj(bud, x, z, a, b, 0, od(n, 17, 6, 12), { e: COKOLY[Math.floor(los(n, 19) * COKOLY.length)] }); const y = bud.czesci[0].y1;
    const p = dodaj(bud, x, z + sz * (b - g), a, g, y, h); if (b > 20) dodaj(bud, x + sx * (a - g), z - sz * g, g, b - g, y, Math.max(y + 8, h2)); nadbudowka(bud, n, p.x, p.z, a, g, h - 1.5); return bud;
  }
  /* zabudowa wzdłuż chodnika: domy ściana przy ścianie na każdym boku kwartału, w środku zostaje podwórko. gesto = 1 zwarta, 0 pojedyncze domy */
  function pierzeja(bl, gesto, wys) {
    const w = bl.rog, k = w.length, stoi = [], bok = w.map((p, i) => { const q = w[(i + 1) % k], l = hyp(q[0] - p[0], q[1] - p[1]); return { p, l, kx: (q[0] - p[0]) / l, kz: (q[1] - p[1]) / l }; }); let nr = 0;
    /* wielokąt obiega się tak, że wnętrze leży po stronie (-kz, kx) */
    const wSrodku = r => { for (const i of [-1, 1]) for (const j of [-1, 1]) { const x = r.x + i * r.a * r.kx - j * r.b * r.kz, z = r.z + i * r.a * r.kz + j * r.b * r.kx; if (bok.some(b => (x - b.p[0]) * -b.kz + (z - b.p[1]) * b.kx < -.05) || brzeg(x, z) < 25) return false; } return true; };
    const kolej = bl.prosty ? (los(bl.n, 60) < .5 ? [0, 2, 1, 3] : [1, 3, 0, 2]) : bok.map((_, i) => i).sort((a, b) => bok[b].l - bok[a].l);
    for (const i of kolej) {
      const b = bok[i], kat = Math.atan2(b.kz, b.kx), prosto = Math.abs(Math.round(kat / Math.PI * 2) - kat / Math.PI * 2) < 1e-6;
      for (let s = gesto < 1 ? od(bl.n, 61 + i, 0, 9) : 0; s < b.l - 9;) {
        const n = bl.n * 40 + ++nr; if (nr > 38) break; const G = od(n, 9, 12, 16) / 2; let dl = gesto === 1 ? od(n, 10, 34, 74) : od(n, 10, 20, 38); if (b.l - s - dl < 16) dl = b.l - s; let r = null;
        if (gesto < 1 && los(n, 12) > gesto + .2) { s += dl * .7; continue; }
        for (; dl >= 9; dl -= 1) { const m = s + dl / 2, x = b.p[0] + b.kx * m - b.kz * G, z = b.p[1] + b.kz * m + b.kx * G, q = prosto && Math.abs(b.kx) < .5 ? { x, z, a: G, b: dl / 2, kx: 1, kz: 0, o: 0 } : { x, z, a: dl / 2, b: G, kx: prosto ? 1 : b.kx, kz: prosto ? 0 : b.kz, o: prosto ? 0 : kat }; if (wSrodku(q) && !stoi.some(t => zachodza(q, t, gesto === 1 ? -.05 : 5))) { r = q; break; } }
        if (!r) { s += 1; continue; } stoi.push(r); const h = wys(n), bud = nowy(n, 'niski', h > 27 ? BIUROWCE[Math.floor(los(n, 8) * BIUROWCE.length)] : NISKIE[Math.floor(los(n, 8) * NISKIE.length)], r.o); dodaj(bud, r.x, r.z, r.a, r.b, 0, h);
        if (h > 17 && los(n, 13) < .3 && Math.min(r.a, r.b) > 5.5 && dl > 16) dodaj(bud, r.x, r.z, r.a - 2.4, r.b - 2.4, h - MUREK, h + 2.6);   /* cofnięte ostatnie piętro */
        else if (h > 17 && los(n, 14) < .7) { const f = od(n, 15, -.6, .6) * (dl / 2 - 3); dodaj(bud, r.x + (r.a > r.b ? r.kx * f : 0), r.z + (r.a > r.b ? r.kz * f : f), 1.7, 1.7, h - MUREK, h + 2.4, { e: DACH }); }
        s += dl + (gesto < 1 ? od(n, 16, 12, 32) : los(n, 16) < .07 ? 4.5 : 0);
      }
    }
  }
  /* podwórka: duże dostają drugą linię niskiej zabudowy i parking, małe oficyny i garaże. Parking trzyma się kratki 4,9 m, z której czyta go grunt */
  const parkingi = [], KP = 2 * POL / 512;
  function podworko(bl, h) {
    const l = budynki.filter(b => Math.floor(b.n / 40) === bl.n).flatMap(b => b.czesci), X = bl.rog.map(p => p[0]), Z = bl.rog.map(p => p[1]), x0 = Math.min(...X) + 19, x1 = Math.max(...X) - 19, z0 = Math.min(...Z) + 19, z1 = Math.max(...Z) - 19, n = bl.n * 40 + 39.5, w = x1 - x0, d = z1 - z0; let ile = 0;
    const wolne = (q, m) => q.x - q.a >= x0 - 5 && q.x + q.a <= x1 + 5 && q.z - q.b >= z0 - 5 && q.z + q.b <= z1 + 5 && !l.some(t => zachodza(q, t, m)) && !parkingi.some(t => zachodza(q, t, 2)) && [-1, 1].every(i => brzeg(q.x + i * q.a, q.z) > 40 && brzeg(q.x, q.z + i * q.b) > 40);
    if (Math.max(w, d) > 45 && Math.min(w, d) > 24) {
      for (let i = 0; i < 12; i++) {   /* parking: miejsca, przejazd, miejsca */
        const kx = Math.floor(od(n, 200 + i, 5, 11)), kz = Math.min(w, d) > 50 && los(n, 220) < .5 ? 6 : 3, a = -POL + KP * Math.round((od(n, 240 + i, x0, x1) + POL) / KP - kx / 2), c = -POL + KP * 3 * Math.round((od(n, 260 + i, z0, z1) + POL) / KP / 3 - kz / 6), q = { x: a + kx * KP / 2, z: c + kz * KP / 2, a: kx * KP / 2, b: kz * KP / 2, kx: 1, kz: 0 };
        if (wolne(q, 1.5)) { parkingi.push(q); break; }
      }
      const poX = w >= d, dl = Math.max(w, d), rzad = (Math.min(w, d) > 62 ? [-.28, .28] : [0]);
      rzad.forEach((r, j) => { for (let s = 0, i = 0; s < dl - 10; i++) { const m = n + j / 3 + i / 50, L = od(m, 300, 9, 24), u = (poX ? x0 : z0) + s + L / 2, v = (poX ? (z0 + z1) / 2 : (x0 + x1) / 2) + r * Math.min(w, d), g = od(m, 301, 4.2, 5.6), q = { x: poX ? u : v, z: poX ? v : u, a: poX ? L / 2 : g, b: poX ? g : L / 2, kx: 1, kz: 0 }; if (wolne(q, 6)) { l.push(dodaj(nowy(m, 'niski', NISKIE[Math.floor(los(m, 8) * NISKIE.length)]), q.x, q.z, q.a, q.b, 0, 3.3 * Math.floor(od(m, 302, 2, h)) + 1.2)); s += L + od(m, 303, 0, 9); } else s += 5; } });
    }
    for (let i = 0; i < 10 && ile < 2; i++) { const w = los(n, i) < .5, a = od(n, i + 20, 4, 9), b = od(n, i + 40, 3, 5), q = { x: od(n, i + 60, x0, x1), z: od(n, i + 80, z0, z1), a: w ? a : b, b: w ? b : a, kx: 1, kz: 0 }; if (!wolne(q, 5)) continue; const s = nowy(n + .9 + i / 100, 'niski', NISKIE[i % NISKIE.length]); l.push(dodaj(s, q.x, q.z, q.a, q.b, 0, od(n, i + 100, 4.5, 7.5))); ile++; }
  }
  {
    /* dziesięć najwyższych: kwartały najbliżej środka, z losową poprawką; każda innej wysokości, sąsiednie w innym kształcie */
    const centrum = bloki.filter(b => b.prosty && !b.rodzaj && Math.min(b.rog[1][0] - b.rog[0][0], b.rog[2][1] - b.rog[1][1]) > 44).sort((p, q) => p.r + 170 * los(p.n, 31) - q.r - 170 * los(q.n, 31)).slice(0, 10), wys = [300, 258, 222, 249, 231, 266, 226, 240, 253, 235], ksz = [0, 2, 1, 3, 4, 2, 0, 1, 3, 2];
    for (const k of bloki) {
      if (k.rodzaj) continue; const g = brzeg(k.x, k.z), c = centrum.indexOf(k), poludnie = T.gladko(500, 900, k.z);
      if (k.r < 610 && k.prosty) {
        const x0 = k.rog[0][0], x1 = k.rog[1][0], z0 = k.rog[0][1], z1 = k.rog[2][1], w = x1 - x0, d = z1 - z0, nx = w > 128 && d < 74 ? 3 : w > 74 || w >= d ? 2 : 1, nz = d > 74 || nx === 1 ? 2 : 1, px = [x0, x1], pz = [z0, z1];
        for (let i = 1; i < nx; i++) px.splice(i, 0, x0 + w * (i / nx + od(k.n, 40 + i, -.07, .07))); if (nz > 1) pz.splice(1, 0, z0 + d * od(k.n, 45, .42, .58));
        let naj = 0; if (c >= 0) for (let i = 0, s = 0; i < nx * nz; i++) { const p = (px[i % nx + 1] - px[i % nx]) * (pz[(i / nx | 0) + 1] - pz[i / nx | 0]); if (p > s) { s = p; naj = i; } }
        for (let i = 0; i < nx * nz; i++) {
          const n = k.n * 40 + i, u = i % nx, v = i / nx | 0, x = (px[u] + px[u + 1]) / 2, z = (pz[v] + pz[v + 1]) / 2, a = (px[u + 1] - px[u]) / 2, b = (pz[v + 1] - pz[v]) / 2, sx = u ? 1 : -1, sz = nz > 1 ? v ? 1 : -1 : los(n, 18) < .5 ? -1 : 1, r = hyp(x, z);
          if (c >= 0 && i === naj) wieza(n, x, z, a, b, wys[c], ksz[c], NAJWYZSZE[c], c === 0);
          else if (Math.min(a, b) > 15 && los(n, 32) < .74 - .4 * T.gladko(150, 600, r) - .3 * poludnie) wieza(n, x, z, a, b, 3.7 * Math.round(Math.max(66, Math.min(180, (185 - 95 * T.gladko(180, 600, r)) * od(n, 34, .55, 1.05))) / 3.7), Math.floor(los(n, 36) * 5), SREDNIE[Math.floor(los(n, 8) * SREDNIE.length)]);
          else sredni(n, x, z, a, b, 3.7 * Math.round(od(n, 34, 24, 66 - 26 * T.gladko(200, 600, r)) / 3.7) + 1, sx, sz);
        }
      } else if (g > -20) { const luz = g < 70 ? .25 : g < 190 ? .6 : 1; pierzeja(k, luz, n => 3.4 * Math.round(luz < 1 ? od(n, 34, 2, 4.6 - poludnie) : od(n, 34, 4.6, 9.4 - 3.4 * poludnie + (k.r < 720 ? 2 : 0))) + 1.2); if (luz > .5 && k.prosty) podworko(k, luz === 1 ? 4.6 : 3.4); }
    }
    /* ta sama elewacja najwyżej na dwóch budynkach w pobliżu; bloki z balkonami tylko na dwóch średnich wieżach */
    budynki.filter(b => b.rodzaj === 'wieza' && b.czesci.at(-2).y1 < 150).filter((_, i) => i === 9 || i === 31).forEach(b => { for (const p of b.czesci) if (p.e === b.e) p.e = RZADKIE; b.e = RZADKIE; });
    budynki.forEach((b, i) => {
      const { x, z } = b.czesci[0], bliskie = budynki.slice(0, i).filter(q => hyp(q.czesci[0].x - x, q.czesci[0].z - z) < 85), ile = e => bliskie.filter(q => q.e === e).length, l = b.rodzaj === 'wieza' ? SREDNIE : b.rodzaj === 'sredni' || BIUROWCE.includes(b.e) && !NISKIE.includes(b.e) ? BIUROWCE : NISKIE;
      if (b.e === RZADKIE || NAJWYZSZE.includes(b.e) && !SREDNIE.includes(b.e) || ile(b.e) < 2) return; const e = [...l].sort((p, q) => ile(p) - ile(q))[0]; for (const p of b.czesci) if (p.e === b.e) p.e = e; b.e = e;
    });
    /* około co trzeci niższy budynek jest ciepły: piaskowiec, krem, ochra; cegła jest ciepła sama z siebie */
    const CIEPLE = [[1.16, 1.02, .80], [1.22, 1.08, .88], [1.14, .94, .72], [1.20, .98, .82]], jasne = nrE('28 29 30 34 32');
    for (const b of budynki) if (b.rodzaj !== 'wieza' && (jasne.includes(b.e) ? los(b.n, 91) < .5 : true)) { const k = jasne.includes(b.e) ? CIEPLE[Math.floor(los(b.n, 92) * 4)] : [1.12, 1, .92]; b.kolor = k.map(q => q * od(b.n, 6, .85, 1.15)); }
    /* urządzenia na dachach: szafy klimatyzacji, centrale i maszty tam, gdzie nic wyższego nie stoi; są w spisie części, więc też można o nie zawadzić */
    for (const b of budynki) {
      const n = b.n * 7 + 3, dachy = b.czesci.filter(p => p.e < DACH && Math.min(p.a, p.b) * p.t > 5.5);
      dachy.forEach((p, i) => {
        const A = p.a * p.t - 1.6 - p.c * .4, B = p.b * p.t - 1.6 - p.c * .4, ile = Math.min(7, Math.round(A * B / 60)), y = p.y1 - MUREK;
        for (let k = 0, s = i * 40 + 400; k < ile; k++) {
          const duze = los(n, s + k) < .4, a = duze ? od(n, s + k + 7, 1.4, 2.4) : 1, c = duze ? od(n, s + k + 14, 2.2, 3.6) : 1, u = od(n, s + k + 21, -1, 1) * (A - a), v = od(n, s + k + 28, -1, 1) * (B - c), q = { x: p.x + u * p.kx - v * p.kz, z: p.z + u * p.kz + v * p.kx, a, b: c, kx: p.kx, kz: p.kz }; if (A < a || B < c) continue;
          if (b.czesci.some(t => t !== p && t.y1 > p.y1 - .2 && t.y0 < p.y1 + .5 && zachodza(q, t, .8))) continue; dodaj(b, q.x, q.z, a, c, y, y + (duze ? od(n, s + k + 35, 2.2, 3.4) : 1.8), { e: ZALUZJE, drobna: true });
        }
      });
      const g = b.czesci.reduce((p, q) => q.y1 > p.y1 && q.e < DACH ? q : p); if (b.rodzaj === 'wieza' && !b.czesci.some(p => p.cienka) && los(n, 300) < .45) dodaj(b, g.x + g.a * g.t * .55, g.z - g.b * g.t * .55, .22, .22, g.y1 - MUREK, g.y1 + od(n, 301, 7, 16), { e: DACH, t: .4, cienka: true });
      /* piętra techniczne: ciemny pas żaluzji co kilkanaście pięter w budynkach od 170 m */
      const h = g.y1; b.techniczne = []; if (h > 170) for (let y = od(n, 302, 46, 62); y < h - 26; y += od(n, 303 + b.techniczne.length, 50, 66)) b.techniczne.push(y);
    }
    for (const b of budynki) { b.min = [1e9, 1e9]; b.max = [-1e9, -1e9]; b.h = 0; for (const p of b.czesci) { p.x += SX; p.z += SZ; p.ox = p.a * Math.abs(p.kx) + p.b * Math.abs(p.kz); p.oz = p.a * Math.abs(p.kz) + p.b * Math.abs(p.kx); b.min[0] = Math.min(b.min[0], p.x - p.ox); b.max[0] = Math.max(b.max[0], p.x + p.ox); b.min[1] = Math.min(b.min[1], p.z - p.oz); b.max[1] = Math.max(b.max[1], p.z + p.oz); b.h = Math.max(b.h, p.y1); } }
  }

  /* ---------- zderzenia: kratka 50 m, w każdej lista części, które o nią zahaczają ---------- */
  const SZCZYT = Math.max(...budynki.map(b => b.h)) + 1, KR = 50, KN = 2 * POL / KR, kratka = Array.from({ length: KN * KN }, () => []), ZAP = 3;   /* zapas dla pytań „czy jest bliżej niż” */
  for (const p of czesci) for (let j = Math.floor((p.z - p.oz - ZAP - SZ + POL) / KR); j <= (p.z + p.oz + ZAP - SZ + POL) / KR; j++) for (let i = Math.floor((p.x - p.ox - ZAP - SX + POL) / KR); i <= (p.x + p.ox + ZAP - SX + POL) / KR; i++) kratka[j * KN + i].push(p);
  let wl = false; const pomijane = new Set();
  /* część, w której leży punkt (powiększona o zapas), albo null */
  function trafia(x, y, z, zapas = 0) {
    const i = Math.floor((x - SX + POL) / KR), j = Math.floor((z - SZ + POL) / KR); if (y > SZCZYT + zapas || i < 0 || j < 0 || i >= KN || j >= KN) return null;
    for (const p of kratka[j * KN + i]) {
      if (y >= p.y1 + zapas || p.y0 && y < p.y0 - zapas) continue; const k = p.t === 1 ? 1 : 1 + (p.t - 1) * Math.min(1, Math.max(0, (y - p.y0) / (p.y1 - p.y0))), X = x - p.x, Z = z - p.z, dx = Math.abs(X * p.kx + Z * p.kz), dz = Math.abs(Z * p.kx - X * p.kz);
      if (dx < p.a * k + zapas && dz < p.b * k + zapas && dx + dz < (p.a + p.b - p.c) * k + zapas * 1.4142 && !pomijane.has(p.bud)) return p;
    }
    return null;
  }

  /* ---------- drzewa miejskie i stojące samochody ---------- */
  const kratkaD = new Map(), doDrzew = [], auta = [];
  const drzewo = (x, z, w, n) => { if (trafia(x + SX, 3, z + SZ, 2.2)) return; x += SX; z += SZ; const t = { x, y: T.wysokosc(x, z), z, w, o: los(n, 4), miasto: 'tylko' }; doDrzew.push(t); const k = Math.floor(x / KR) + ',' + Math.floor(z / KR); kratkaD.has(k) ? kratkaD.get(k).push(t) : kratkaD.set(k, [t]); };
  {
    let n = 90000; const [A, P] = ulice;
    for (let s = -1200; s < 1200; s += 13) {
      n += 8; const j = i => od(n, 10 + i, -1.5, 1.5);
      for (const zn of [-1, 1]) {
        if (brzeg(0, s) > 40) { if (odJezdni(zn * 3, s + zn * 3, A) > 5) drzewo(zn * 3, s + zn * 3 + j(0), od(n + zn, 20, 7, 10), n + zn); if (odJezdni(zn * 27, s, A) > 5) drzewo(zn * 27, s + j(1), od(n + zn, 21, 8, 11), n + 3 + zn); }
        if (brzeg(s, 0) > 40 && odJezdni(s, zn * 24, P) > 5) drzewo(s + j(2), zn * 24, od(n + zn, 22, 8, 11), n + 6 + zn);
      }
      if (brzeg(s, 0) > 40 && odJezdni(s, 0, P) > 5) drzewo(s, 0, od(n, 23, 6, 9), n);
    }
    for (const b of bloki) {
      const x0 = Math.min(...b.rog.map(p => p[0])), x1 = Math.max(...b.rog.map(p => p[0])), z0 = Math.min(...b.rog.map(p => p[1])), z1 = Math.max(...b.rog.map(p => p[1])), g = brzeg(b.x, b.z), pole = (x1 - x0) * (z1 - z0);
      if (b.r < 610 && !b.rodzaj || g < -60) continue; const ile = b.rodzaj === 'park' ? pole / 150 : b.rodzaj === 'plac' ? 0 : g < 190 ? pole / 520 : pole / 520;
      /* drzewa rosną kępami, nie w równych odstępach */
      for (let i = 0; i < ile; i++) { n++; const g = b.rodzaj ? n : n - n % 6, R = b.rodzaj ? 0 : 7.5, x = od(g, 1, x0 + 3, x1 - 3) + od(n, 5, -R, R), z = od(g, 2, z0 + 3, z1 - 3) + od(n, 6, -R, R), q = odJezdni(x, z), k = Math.min(x - x0, x1 - x, z - z0, z1 - z); if (k > 1 && q > 7 && !(b.rodzaj && k > 5.5 && k < 12) && brzeg(x, z) > -40 && !parkingi.some(p => Math.abs(x - p.x) < p.a + 2 && Math.abs(z - p.z) < p.b + 2)) drzewo(x, z, od(n, 3, 7, 12), n); }
      if (b.rodzaj === 'plac') for (let x = x0 + 6; x < x1 - 4; x += 10) for (const z of [z0 + 6, z1 - 6]) drzewo(x, z, od(++n, 3, 6, 8), n);
    }
    for (const p of parkingi) for (let r = 0; r < Math.round(2 * p.b / KP); r++) if (r % 3 !== 1) for (let x = p.x - p.a + 1.25; x < p.x + p.a; x += 2.5) if (los(++n, 53) < .6) auta.push({ x: x + SX, z: p.z - p.b + (r + .5) * KP + SZ, kx: 0, kz: los(n, 54) < .5 ? 1 : -1, n });
    /* samochody: przy krawężnikach i pojedyncze na pasach, zawsze poza skrzyżowaniami; ruch prawostronny */
    for (const u of ulice) for (const zn of [-1, 1]) {
      const stan = (s, d, n) => { const x = u.x + u.kx * s - u.kz * d * zn, z = u.z + u.kz * s + u.kx * d * zn; if (brzeg(x, z) < 45 || odJezdni(x, z, u) < 8 || Math.abs(s) > u.dl - 6) return; auta.push({ x: x + SX, z: z + SZ, kx: u.kx * zn, kz: u.kz * zn, n }); };
      n++; for (let s = -u.dl + 4, i = 0; s < u.dl; s += 6.1, i++) if (los(n * 7 + i, 50) < (hyp(u.x + u.kx * s, u.z + u.kz * s) < 620 ? .55 : .33)) stan(s + od(i, n % 97, -.5, .5), u.jezdnia - 1.15, n * 613 + i);
      for (let p = 0; p < u.pasy; p++) { n++; for (let s = -u.dl + od(n, 51, 0, 60), i = 0; s < u.dl; s += od(n * 5 + i, 52, 16, 110), i++) stan(s, u.zielen + 3.3 * (p + .5), n * 613 + i + 300); }
    }
  }
  const wDrzewo = (x, y, z) => { if (y > 60) return false; const i = Math.floor(x / KR), j = Math.floor(z / KR); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = kratkaD.get((i + a) + ',' + (j + b)); if (l) for (const t of l) if (y < t.y + t.w * .85 && hyp(x - t.x, z - t.z) < t.w * .13) return true; } return false; };
  const dawna = T.przeszkoda, wKwadracie = (x, z, m = 0) => Math.abs(x - SX) < POL + m && Math.abs(z - SZ) < POL + m;
  T.przeszkoda = (x, y, z) => wl && wKwadracie(x, z, 4) ? trafia(x, y, z) ? 'budynek' : wDrzewo(x, y, z) ? 'drzewo' : null : dawna(x, y, z);

  /* iglica jest cieńsza niż odstęp między punktami, którymi samolot sprawdza zderzenia, dlatego ma własne, gęste sprawdzenie skrzydeł i kadłuba */
  const cienkie = czesci.filter(p => p.cienka), obrys = [], v = new THREE.Vector3();
  for (let i = -16; i <= 16; i++) { const x = i * 6.85 / 16, a = Math.abs(x); obrys.push([x, a * .9 - 4.65], [x, 2.6]); if (a < 4.3) obrys.push([x, 7.1]); } for (let z = -11.1; z < 7.7; z += 1.4) obrys.push([0, z]);   /* F-22: przód i tył skrzydeł, stery, kadłub */
  function iglica(s, dt) {
    if (!wl) return false;
    for (const p of cienkie) {
      if (pomijane.has(p.bud) || Math.abs(s.p.x - p.x) > 14 || Math.abs(s.p.z - p.z) > 14 || s.p.y > p.y1 + 12 || s.p.y < p.y0 - 12) continue;
      const ile = Math.max(2, Math.ceil(s.v.length() * dt / (p.a * 1.6 + .2)));   /* cienki maszt: sprawdzamy co kilkadziesiąt centymetrów drogi */
      for (const [x, z] of obrys) for (let c = 0; c < ile; c++) { v.set(x, 0, z).applyQuaternion(s.q).add(s.p).addScaledVector(s.v, -dt * c / ile); const k = p.a * (1 + (p.t - 1) * (v.y - p.y0) / (p.y1 - p.y0)) + .15; if (v.y > p.y0 && v.y < p.y1 && Math.abs(v.x - p.x) < k && Math.abs(v.z - p.z) < k) return true; }
    }
    return false;
  }

  for (const t of T.drzewa) if (wKwadracie(t.x, t.z)) t.miasto = true;   /* tych drzew nie ma, gdy stoi miasto */
  T.drzewa.push(...doDrzew);                                             /* a te są tylko w mieście (miasto: 'tylko') */
  const zbior = [];   /* kto rysuje drzewa, dopisuje tu funkcję, która je chowa i oddaje */
  const M = T.miasto = {
    WARSTWY, PARTER, ZALUZJE, MUREK, DACH, SX, SZ, POL, ulice, bloki, parkingi, auta, brzeg, budynki, czesci, trafia, iglica, wKwadracie, get wl() { return wl; },
    drzewa(f) { zbior.push(f); f(wl); },
    /* czy to drzewo widać, gdy miasto jest włączone (tak) albo nie */
    widac: (t, tak) => !t.miasto || (t.miasto === 'tylko') === tak,
    /* budynek, w którym samolot właśnie jest, nie działa, dopóki z niego nie wyleci */
    wlacz(tak, p) { wl = tak; pomijane.clear(); if (tak && p) for (const b of budynki) if (M.przy(b, p, 14)) pomijane.add(b); for (const f of zbior) f(tak); },
    przy: (b, p, m) => p.y < b.h + m && p.x > b.min[0] - m && p.x < b.max[0] + m && p.z > b.min[1] - m && p.z < b.max[1] + m,
    pilnuj(p) { for (const b of pomijane) if (!M.przy(b, p, 16)) pomijane.delete(b); },
    pomijane,
  };
})();
