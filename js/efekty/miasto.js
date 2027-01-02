/* EFEKT „Miasto”: wieżowce i ulice na wprost pasa. Plan i zderzenia są w js/miasto.js, grafiki w modele/miasto.js (autorzy zdjęć: modele/AUTORZY-MODELI.txt).
   Wszystkie budynki to jedna siatka i jedna tekstura z warstwami, więc karta dostaje jedno polecenie, a procesor nie robi nic dla pojedynczego budynku.
   Na każdej ścianie jest całkowita liczba okien i pięter, dlatego nic nie jest ucięte na rogu ani pod dachem.
   Grunt miasta leży na dokładnie tych samych trójkątach co teren (z przewagą głębi, jak pas), więc nie migocze i nie zmienia wysokości.
   Wyłączone miasto: siatki są ukryte, a drzewa z doliny wracają. */
(function () {
  const L = globalThis.LOT, { renderer: R, scena } = L.gra, T = L.teren, M = T.miasto, V3 = THREE.Vector3, BOKK = 1024, { WARSTWY, DACH, PARTER, ZALUZJE, MUREK } = M, ILE = WARSTWY.length + 2, nrW = n => WARSTWY.findIndex(w => w.nazwa.endsWith(n));
  const grupa = new THREE.Group(); grupa.name = 'miasto'; grupa.visible = false; grupa.matrixAutoUpdate = false;

  /* ---------- tekstury ---------- */
  const warstwy = (bajty, srgb, bok) => { const t = new THREE.DataArrayTexture(bajty, bok, bok, ILE); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, R.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  const U = { miK: { value: null }, miU: { value: null }, miB: { value: null }, miG: { value: null }, miSzum: { value: null }, miSwieci: { value: 0 }, miWolne: { value: 0 }, miAo: { value: null }, miZ: { value: null } };
  /* warstwy malowane na płótnie: dach z łatami i zaciekami (kafel 36 m), witryny parteru, żaluzje. Maska szyb idzie osobno do przezroczystości */
  function rysowane(papa) {
    const N = BOKK, pl = document.createElement('canvas'), c = pl.getContext('2d', { willReadFrequently: true }), l = T.los, szary = v => { const q = Math.round(255 * (v < .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); return `rgb(${q},${q},${q})`; }, bierz = szyba => { const d = c.getImageData(0, 0, N, N).data, o = new Uint8Array(d.length); /* wiersze od dołu */ for (let y = 0; y < N; y++) o.set(d.subarray(y * N * 4, (y + 1) * N * 4), (N - 1 - y) * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) o[(y * N + x) * 4 + 3] = szyba && szyba(x / N, y / N) ? 255 : 40; return o; };
    pl.width = pl.height = N; const p = (x, y, w, h, f) => { c.fillStyle = f; for (const i of [0, -N]) for (const j of [0, -N]) c.fillRect(x + i, y + j, w, h); };
    c.globalAlpha = 1; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) c.drawImage(papa, i * N / 6, j * N / 6, N / 6 + 1, N / 6 + 1);
    for (let n = 0; n < 46; n++) { c.globalAlpha = .03 + .06 * l(n, 501); p(l(n, 502) * N, l(n, 503) * N, 60 + 220 * l(n, 504), 40 + 170 * l(n, 505), l(n, 506) < .62 ? '#000' : '#fff'); }
    for (let n = 0; n < 34; n++) { const x = l(n, 511) * N, y = l(n, 512) * N, r = 30 + 110 * l(n, 513); for (const i of [0, -N, N]) for (const j of [0, -N, N]) { const g = c.createRadialGradient(x + i, y + j, 0, x + i, y + j, r); g.addColorStop(0, `rgba(0,0,0,${.35 + .4 * l(n, 514)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = .08; c.fillStyle = g; c.fillRect(x + i - r, y + j - r, 2 * r, 2 * r); } }
    c.globalAlpha = .12; for (let i = 0; i < 24; i++) p(i * N / 24, 0, 2, N, '#000'); const dach = bierz();
    /* parter: dwa przęsła po 6 m, słupy, drzwi i szyby z ramami, nad nimi kamienny pas */
    const m = N / 12, h = N / 5; c.globalAlpha = 1; p(0, 0, N, N, szary(.27)); for (let n = 0; n < 40; n++) { c.globalAlpha = .07; p(l(n, 521) * N, l(n, 522) * N, 90, 60, n % 2 ? '#000' : '#fff'); } c.globalAlpha = 1;
    const okno = []; for (let q = 0; q < 2; q++) { const x0 = q * 6 + .42; p(x0 * m, N - 3.45 * h, 5.16 * m, 3.05 * h, szary(.035)); for (let k = 0; k < 4; k++) { const x = x0 + .06 + k * 1.29, g = c.createLinearGradient(0, N - 3.4 * h, 0, N - .45 * h); g.addColorStop(0, szary(.13 + .10 * l(q * 4 + k, 531))); g.addColorStop(.45, szary(.07)); g.addColorStop(1, szary(.045)); c.fillStyle = g; c.fillRect(x * m, N - 3.36 * h, 1.17 * m, 2.88 * h); okno.push([x, x + 1.17]); } }
    const parter = bierz((x, y) => y > .096 && y < .672 && okno.some(o => x * 12 > o[0] && x * 12 < o[1]));
    c.globalAlpha = 1; for (let k = 0; k < 4; k++) { const g = c.createLinearGradient(0, k * N / 4, 0, (k + 1) * N / 4); g.addColorStop(0, szary(.42)); g.addColorStop(.55, szary(.25)); g.addColorStop(.6, szary(.03)); g.addColorStop(1, szary(.05)); c.fillStyle = g; c.fillRect(0, k * N / 4, N, N / 4); } return [[DACH, dach], [PARTER, parter], [ZALUZJE, bierz()]];
  }
  /* gdy pliku z grafikami nie ma: gładkie ściany w zwykłych kolorach z równymi oknami i szary dach */
  let bezGrafik = false;
  function zastepcze(N) {
    const o = new Uint8Array(N * N * 4 * ILE), BARWY = [[/szklo|kurtyna|lustro/, [112, 124, 134]], [/cegla$|cegla-pasy/, [158, 112, 90]], [/jasna|biale|kamien/, [188, 180, 164]], [/ciemne/, [104, 102, 100]], [/dach/, [104, 103, 101]], [/./, [158, 154, 146]]];
    for (let i = 0; i < ILE; i++) {
      const w = WARSTWY[i], mur = w ? BARWY.find(b => b[0].test(w.nazwa))[1] : [140, 137, 131], kol = w ? w.kolumn || 0 : i === PARTER ? 4 : 0, rz = w ? w.pieter || 0 : i === PARTER ? 1 : 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = x / N * kol % 1, b = y / N * rz % 1, okno = kol && a > .2 && a < .8 && b > .25 && b < .8; o.set(okno ? [58, 66, 74, 255] : [...mur, 40], ((i * N + y) * N + x) * 4); }
    }
    return o;
  }
  const wczytane = (async () => {
    const v = globalThis.LOT_WERSJE?.miasto; await new Promise((ok, zle) => { const s = document.createElement('script'); s.src = 'modele/miasto.js' + (v ? '?v=' + v : ''); s.onload = () => { s.remove(); ok(); }; s.onerror = () => zle(new Error('Brak pliku modele/miasto.js')); document.head.append(s); });
    const D = globalThis.LOT_MODELE.miasto; delete globalThis.LOT_MODELE.miasto; const obraz = async t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return createImageBitmap(new Blob([b], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY' }); };
    const obrazy = await Promise.all(D.map(obraz)), kolor = warstwy(null, true, BOKK), gl = R.getContext();
    /* kolor idzie z obrazka prosto na kartę, warstwa po warstwie, a pomniejszone kopie raz na końcu */
    kolor.source.dataReady = false; R.initTexture(kolor); R.state.bindTexture(gl.TEXTURE_2D_ARRAY, R.properties.get(kolor).__webglTexture);
    for (const [k, w] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, w);
    const dachZ = obrazy[DACH]; for (let i = 0; i < obrazy.length; i++) if (i !== DACH) { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, BOKK, BOKK, 1, gl.RGBA, gl.UNSIGNED_BYTE, obrazy[i]); obrazy[i].close(); }
    for (const [i, d] of rysowane(dachZ)) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, BOKK, BOKK, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); dachZ.close();
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY); R.state.unbindTexture(); U.miK.value = kolor;
  })().catch(e => { console.error(e); bezGrafik = true; U.miK.value = warstwy(zastepcze(256), true, 256); });

  /* ---------- siatka budynków ---------- */
  const obrysy = (p, d) => { const a = p.a - d, g = p.b - d, c = p.c && Math.max(.1, p.c - d * .586); return c ? [[a, -g + c], [a, g - c], [a - c, g], [c - a, g], [-a, g - c], [-a, c - g], [c - a, -g], [a - c, -g]] : [[a, -g], [a, g], [-a, g], [-a, -g]]; };
  function bryly() {
    const poz = [], nor = [], uv = [], kol = [], dol = [], ind = [], kawalki = [], pola = new Map(), PAPY = [[.13, .13, .135], [.30, .29, .27], [.56, .56, .55], [.27, .165, .13], [.21, .215, .22]];
    for (const b of M.budynki) { const k = Math.floor((b.min[0] + b.max[0]) / 2 / 320) + ',' + Math.floor((b.min[1] + b.max[1]) / 2 / 320); pola.has(k) ? pola.get(k).push(b) : pola.set(k, [b]); }
    /* drobiazgi (murki attyk od środka, urządzenia na dachach) idą osobno: daleko są mniejsze od piksela, a kosztowałyby jak duże ściany */
    let podstawa = 0, P = null, drobne = [], poziom = 0;
    /* wierzchołek w układzie części: obrót potrzebny jest tylko budynkom przy ukośnej ulicy */
    const w = (x, y, z, n, u, v, c, e) => { poz.push(P.x + x * P.kx - z * P.kz, y, P.z + x * P.kz + z * P.kx); nor.push(n[0] * P.kx - n[2] * P.kz, n[1], n[0] * P.kz + n[2] * P.kx); uv.push(u, v); kol.push(...c.map(q => Math.min(255, Math.round(q / 1.7 * 255))), e); dol.push(podstawa); return poz.length / 3 - 1; };
    /* Każdy kawałek miasta jest w trzech wersjach. 0: wszystko. 1 (od DALEJ metrów): bez podziałów na kafle i murków. 2 (od DALEKO): jedna płaszczyzna na ścianę.
       Osobno są same bryły (bez kolorów) do przejść pomocniczych; ich ściany leżą dokładnie w tych samych płaszczyznach. */
    const pB = [], iB = [], kB = []; let koniec0 = 0;
    for (poziom = 0; poziom < 3; poziom++) { for (const l of pola.values()) {
      const start = ind.length; drobne = []; const min = new V3(1e9, -1, 1e9), max = new V3(-1e9, 0, -1e9);
      for (const b of l) { min.min({ x: b.min[0], y: -1, z: b.min[1] }); max.max({ x: b.max[0], y: b.h, z: b.max[1] }); b.czesci.forEach((p, nr) => czesc(b, p, b.n * 9 + nr)); }
      l.pudlo = { min, max }; kawalki.push({ start, ile: ind.length - start, min, max, poziom }); if (drobne.length) { kawalki.push({ start: ind.length, ile: drobne.length, min, max, drobne: true }); for (const i of drobne) ind.push(i); }
    } if (!poziom) koniec0 = ind.length; }
    for (const l of pola.values()) { const start = iB.length; for (const b of l) for (const p of b.czesci) if (!p.drobna) bryla(p); const { min, max } = l.pudlo; kB.push({ start, ile: iB.length - start, min, max }); }
    function bryla(p) {
      const mur = p.e < DACH, spod = p.y0 ? p.y0 - (mur ? MUREK + .1 : 0) : -1.2, ob = obrysy(p, p.t === 1 ? 0 : .25), n = ob.length, w = (x, y, z) => { const s = y === spod ? 1 : p.t; pB.push(p.x + (x * p.kx - z * p.kz) * s, y, p.z + (x * p.kz + z * p.kx) * s); return pB.length / 3 - 1; };
      const d = ob.map(([x, z]) => w(x, spod, z)), g = ob.map(([x, z]) => w(x, p.y1, z)); for (let i = 0; i < n; i++) { const j = (i + 1) % n; iB.push(d[i], g[i], d[j], d[j], g[i], g[j]); }
      const od = pB.length / 3, yd = p.y1 - (mur ? MUREK : 0); for (const [x, z] of obrysy(p, mur ? .45 : 0)) { pB.push(p.x + (x * p.kx - z * p.kz) * p.t, yd, p.z + (x * p.kz + z * p.kx) * p.t); } for (let i = 2; i < n; i++) iB.push(od, od + i, od + i - 1);
    }
    function czesc(b, p, los0) {
      if (poziom && p.drobna) return;
      /* pięć rodzajów pokrycia: ciemna papa, żwir, jasna membrana, czerwonawe, szare */
      const dachu = PAPY[Math.min(4, Math.floor(T.los(b.n, 90) * 5.4))]; nadb = dachu.map(q => q * .62 + .03); podstawa = p.y0; P = p; const W = p.e < DACH ? WARSTWY[p.e] : null, H = p.y1 - p.y0, spod = p.y0 ? p.y0 - (W ? MUREK + .1 : 0) : -1.2;
      const obrys = d => obrysy(p, d), ob = obrys(0);
      /* ściana od dołu: wyższy parter z witrynami, piętra, ciemne pasy pięter technicznych, na górze attyka */
      let pasy = [[p.y0, p.y1, p.e]];
      if (W && poziom < 2) {
        pasy = []; let y = p.y0; const g = p.y1 - MUREK; if (!p.y0) { y = b.rodzaj === 'niski' ? 4.2 : 5; pasy.push([0, y, PARTER]); }
        for (const t of b.techniczne) if (t > y + 8 && t + 4.2 < g - 8) { pasy.push([y, t, p.e], [t, t + 4.2, ZALUZJE]); y = t + 4.2; } if (poziom) pasy.push([y, p.y1, p.e]); else pasy.push([y, g, p.e], [g, p.y1, DACH]);
      }
      const muru = b.kolor.map(q => q * .34), ciemny = [.30, .305, .315], blacha = [.95, .96, .98], barwaE = e => e === DACH ? (p.e === DACH ? nadb : muru) : e === ZALUZJE ? (p.e === ZALUZJE ? blacha : ciemny) : b.kolor;
      ob.forEach(([x0, z0], i) => {
        const [x1, z1] = ob[(i + 1) % ob.length], dl = Math.hypot(x1 - x0, z1 - z0), nach = (1 - p.t) * Math.abs(x0 * (z1 - z0) - z0 * (x1 - x0)) / dl / H, m = Math.hypot(1, nach), n = [(z1 - z0) / dl / m, nach / m, -(x1 - x0) / dl / m];
        for (const [ya, yb, e] of pasy) { const barwa = barwaE(e);
          const E = e < DACH ? WARSTWY[e] : null, pieter = E && Math.max(1, Math.round((yb - ya) / (E.wys / E.pieter))), kolumn = E && Math.max(1, Math.round(dl / (E.szer / E.kolumn))), du = E ? Math.floor(T.los(los0, 40 + i) * E.kolumn) : 0, dv = E ? Math.floor(T.los(los0, 50) * E.pieter) : 0, ile0 = p.t === 1 ? 1 : Math.max(1, Math.round((yb - ya) / H * (poziom ? 4 : 12)));
          /* ściana dzieli się też na granicach kafli: każdy kafel w górę zaczyna się od innej kolumny, więc na wieży nie powtarza się ten sam wzór */
          const progi = Array.from({ length: ile0 + 1 }, (_, k) => k / ile0); if (E?.przesuw && !poziom) for (let q = E.pieter - dv; q < pieter; q += E.pieter) if (!progi.some(f => Math.abs(f - q / pieter) < 1e-6)) progi.push(q / pieter); progi.sort((a, b) => a - b);
          for (let i0 = 0; i0 + 1 < progi.length; i0++) { let pop = null; const prz = E?.przesuw ? Math.floor(T.los(los0 * 3 + i, 60 + Math.floor((dv + pieter * (progi[i0] + progi[i0 + 1]) / 2) / E.pieter)) * E.kolumn) : 0;
          for (const f of [progi[i0], progi[i0 + 1]]) {
            const k = f, y = ya + (yb - ya) * f, s = 1 + (p.t - 1) * (y - p.y0) / H, Y = !k && ya === p.y0 ? spod : y, [ku, kv] = e === PARTER ? [Math.max(1, Math.round(dl / 6)) / 2 / dl, 1 / (yb - ya)] : e === ZALUZJE ? [1 / 2.8, 1 / 2.8] : [1 / 36, 1 / 36], u = E ? [(du + prz) / E.kolumn, (du + prz + kolumn) / E.kolumn] : [0, dl * s * ku], v = E ? (dv + pieter * f) / E.pieter : (Y - ya) * kv;
            const q = [w(x0 * s, Y, z0 * s, n, u[1], v, barwa, e), w(x1 * s, Y, z1 * s, n, u[0], v, barwa, e)];
            if (pop) (p.drobna ? drobne : ind).push(pop[0], q[0], pop[1], pop[1], q[0], q[1]); pop = q;
          } }
        }
      });
      if (!W) { const od = poz.length / 3, bl = p.e === ZALUZJE; for (const [x, z] of ob) w(x * p.t, p.y1, z * p.t, [0, 1, 0], (p.x + x) / 36, (p.z + z) / 36, bl ? [.26, .265, .27] : nadb, DACH); for (let i = 2; i < ob.length; i++) (p.drobna ? drobne : ind).push(od, od + i, od + i - 1); return; }
      /* attyka: murek dookoła dachu, a sam dach niżej */
      const we = obrys(.45), yd = p.y1 - MUREK;
      if (!poziom) ob.forEach((A, i) => {
        const j = (i + 1) % ob.length, B = ob[j], a = we[i], c = we[j], dl = Math.hypot(B[0] - A[0], B[1] - A[1]), n = [-(B[1] - A[1]) / dl, 0, (B[0] - A[0]) / dl], t = p.t;
        let q = [A, B, c, a].map(([x, z], k) => w(x * t, p.y1, z * t, [0, 1, 0], (k & 1 ? dl : 0) / 36, 0, muru, DACH)); drobne.push(q[0], q[3], q[1], q[1], q[3], q[2]);
        q = [w(a[0] * t, yd, a[1] * t, n, 0, 0, muru, DACH), w(c[0] * t, yd, c[1] * t, n, dl / 36, 0, muru, DACH), w(a[0] * t, p.y1, a[1] * t, n, 0, .03, muru, DACH), w(c[0] * t, p.y1, c[1] * t, n, dl / 36, .03, muru, DACH)]; drobne.push(q[0], q[1], q[2], q[2], q[1], q[3]);
      });
      const od = poz.length / 3; for (const [x, z] of we) w(x * p.t, yd, z * p.t, [0, 1, 0], (p.x + x) / 36, (p.z + z) / 36, dachu, DACH); for (let i = 2; i < we.length; i++) ind.push(od, od + i, od + i - 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); { const n = new Int16Array(nor.length / 3 * 4); for (let i = 0; i < nor.length; i++) n[Math.floor(i / 3) * 4 + i % 3] = Math.round(nor[i] * 32767); const b = new THREE.InterleavedBuffer(n, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 0, true)); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('miD', new THREE.Float32BufferAttribute(dol, 1)); g.setAttribute('miE', new THREE.BufferAttribute(new Uint8Array(kol), 4)); g.setIndex(new THREE.Uint32BufferAttribute(ind, 1)); const gB = new THREE.BufferGeometry(); gB.setAttribute('position', new THREE.Float32BufferAttribute(pB, 3)); gB.setIndex(new THREE.Uint32BufferAttribute(iB, 1)); return { g, kawalki, gB, kB, koniec0 };
  }
  /* liczby z tabeli WARSTWY jako stałe w shaderze */
  const f2 = q => q.toFixed(4), tabela = (nazwa, f) => `const vec4 ${nazwa}[${ILE}]=vec4[${ILE}](${[...WARSTWY, { kolumn: 2, odbicie: .6 }, {}].map(w => `vec4(${f(w).map(f2).join()})`).join()});`;
  const matBudynki = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0 }); matBudynki.name = 'miasto: budynki';
  matBudynki.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { aoWl: L.ao.U.aoWl, mrWl: L.roughness.U.mrWl });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 miE; attribute float miD; varying vec2 miV; varying vec4 miW; flat varying vec4 miP1,miP2,miP3;\n' + tabela('miOk', w => [w.kolumn || 1, w.pieter || 1, 0, w.tafla || 0]) + tabela('miJa', w => [w.jasno || 1, w.odbicie || 0, 0, 0])).replace('#include <uv_vertex>', '#include <uv_vertex>\n miV=uv; { int k=int(miE.a+.5); vec4 a=miOk[k],j=miJa[k]; miP1=vec4(miE.rgb*(1.7/255.),miE.a); miP2=vec4(normal,j.x); miP3=vec4(a.xy,a.w,j.y); } miW=vec4(position,miD);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define LK_PROSTE
#define LK_SZYBY
#include <common>
precision highp sampler2DArray; uniform sampler2DArray miK; uniform sampler2D miAo; uniform float miSwieci; varying vec2 miV; varying vec4 miW; flat varying vec4 miP1,miP2,miP3; uniform float aoWl;
/* wszystko, co na całej ścianie jest stałe, w trzech czwórkach liczb: im mniej ich przechodzi na piksel, tym szybciej */
#define miC miP1.rgb
#define miL miP1.a
#define miN miP2.xyz
#define miJasno miP2.w
#define miOkna miP3.xy
#define miTafla miP3.z
#define miOdb miP3.w
 uniform float mrWl,miWolne;
float miSz;
vec3 miLos(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }`)
      /* w szybach odbija się niebo ze zdjęcia, a nisko nad ziemią zarys sąsiednich domów i ulica, nie trawa z doliny */
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
vec3 miOdbicie(vec3 r,float sz){
#ifdef HD_MAPA
 vec3 w=hdSwiat(r);
 vec3 g=vec3(w.x,max(w.y,.02),w.z); float m=.03+sz*.25, k=w.x/(abs(w.x)+abs(w.z)), p=floor(k*9.+(w.z>0.?31.:7.)+floor(dot(miW.xz,vec2(.011,.017))));
 float dom=w.y>.5?0.:1.-smoothstep(-m,m,w.y-(.02+.34*miLos(vec2(p,3.)).x-miW.y*.0016)); vec3 c=textureLod(hdMapa,g,sz*5.).rgb*(1.9-.9*sz);
 return dom>0.?mix(c,hdSuma(vec3(0.,1.,0.))*(.12+.09*miLos(vec2(p,9.)).y)*mix(vec3(1.),vec3(.8,.85,.95),smoothstep(0.,-.5,w.y)),dom):c;
#else
 return hdOdbicie(r,sz);
#endif
}
#define hdOdbicie miOdbicie`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 /* wszystko, co ma ściana albo dach, jest w jednej grafice: kolor i maska szyb */
 vec4 miX=texture(miK,vec3(miV,miL)); vec2 miO=miV*miOkna, miF=fwidth(miO), miKom=floor(miO+.001); float miFw=smoothstep(.35,.9,max(miF.x,miF.y)), miOst=1.-smoothstep(350.,550.,vViewPosition.z); vec3 miR=vec3(.5);
 miSz=clamp((miX.a-.157)*1.187,0.,1.); if(miSz>.02&&(miFw<1.||miSwieci>0.)&&(miTafla>.5||miSwieci>0.||vViewPosition.z<350.)) miR=miLos(miKom+miC.rg*97.);
 vec3 miMur=max(mix(vec3(dot(miX.rgb,vec3(.3,.6,.1))),miX.rgb,1.3),0.)*miJasno*miC;
 diffuseColor.rgb=min(miTafla>.5?mix(miMur,vec3(.235,.24,.25)*miC,miSz):miMur,.85)*(miN.y>.5?1.:mix(.80,1.,smoothstep(0.,20.,miW.y)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(.82,mrWl>.5?.06+.08*miFw:.42,miSz);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=miSz*miOdb*(miTafla>.5?1.:miOst);')
      /* szyby nigdy nie stoją idealnie równo, więc słońce, niebo i sąsiednie domy łamią się na nich trochę inaczej w każdym oknie */
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normalize( vNormal )', 'normalize((viewMatrix*vec4(miN,0.)).xyz)'))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+(viewMatrix*vec4((miR-.5)*.016*miSz*(1.-miFw),0.)).xyz);')
      /* zapalone okna, około 5%: pojedyncze i krótkie grupy na jednym piętrze; świeci samo zdjęcie razy ciepłe światło */
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 if(miSwieci>0.&&miSz>.02){ vec3 r=miLos(vec2(miKom.y+3.,floor(miKom.x/4.)+floor(miC.r*971.)+floor(miN.x*2.5+3.)*7.)); float l=max(step(r.x,.035)*step(miR.y,.7),step(miR.x,.027)); l=mix(l,.05,miFw);
  if(l>0.){ /* wnętrze: jasny sufit, ciemniej przy parapecie, nierówny zarys mebli na dole, w części okien roleta do różnej wysokości; wszystko mnoży jasność zdjęcia, więc słupki i ramy zostają */
   vec2 f=fract(miO); float wys=mix(.30,1.45,smoothstep(.10,.95,f.y)), m=.16+.26*miLos(vec2(floor(f.x*3.)+miKom.x*3.,miKom.y+5.)).x; wys*=mix(.42,1.,smoothstep(m-.03,m+.03,f.y));
   float ro=fract(miR.z*13.), dol=1.-.75*fract(miR.x*31.); if(ro<.4) wys=mix(wys,.50+.10*sin(f.y*75.),smoothstep(dol-.02,dol+.02,f.y));
   wys*=smoothstep(0.,.07,f.x)*smoothstep(1.,.93,f.x)*(.78+.44*smoothstep(.55,0.,abs(f.x-miR.y))); float ja=dot(miX.rgb,vec3(.33));
   totalEmissiveRadiance+=miSwieci*(miOdb>.5&&miTafla<.5?.31:.62)*l*miSz*(.30+1.1*miR.z*miR.z)*mix(wys,.72,miFw)*(.16+2.9*min(ja,.42))*mix(vec3(1.),miX.rgb/max(ja,.02),.35)*mix(vec3(1.,.64,.33),vec3(1.,.86,.68),miR.y>.02?fract(miR.y*37.):r.y); } }`)
      /* ciemniej przy ziemi pod ścianą, we wnękach i na dachu przy wyższej części */
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
 if(aoWl>.5&&(miN.y>.5||miW.y-miW.w<(miW.w>1.?7.:45.))){ float h=miW.y-miW.w, z; if(miN.y>.5) z=textureLod(miAo,(miW.xz-miAoS)/${(2 * 1250).toFixed(1)}+.5,max(0.,log2(vViewPosition.z*.0006))).g; else { float d=1.-clamp(h/(miW.w>1.?7.:16.),0.,1.); z=.62*d*d; if(miW.w<1.) z=max(z,1.5*(textureLod(miAo,(miW.xz+miN.xz*6.-miAoS)/${(2 * 1250).toFixed(1)}+.5,0.).r-.13)*(1.-clamp(h/45.,0.,1.))); }
 z=1.-.85*clamp(z,0.,1.); reflectedLight.indirectDiffuse*=z; reflectedLight.indirectSpecular*=z; }
 /* ściany w cieniu dostają światło odbite od ulic i sąsiednich domów, a o złotej godzinie jeszcze od jasnego nieba */
 reflectedLight.indirectDiffuse*=1.4+.7*miSwieci;`)
      .replace('uniform sampler2D miAo;', `uniform sampler2D miAo; const vec2 miAoS=vec2(${M.SX.toFixed(1)},${M.SZ.toFixed(1)});`);
  };
  matBudynki.customProgramCacheKey = () => 'miasto-budynki';

  /* ---------- grunt: ulice, chodniki, trawniki ---------- */
  /* Mapa kratek po 4,9 m: w każdej numery trzech najbliższych ulic i rodzaj kwartału. Dokładne położenie ulicy czyta się z tabeli, więc krawężnik i pasy są ostre z każdej odległości. */
  const KRAT = 512;
  function planUlic() {
    const kr = 2 * M.POL / KRAT, n = KRAT * KRAT, id = new Uint16Array(n * 4), od = new Float32Array(n * 3).fill(1e9), ob = new Float32Array(n).fill(1e9), t = new Float32Array(M.ulice.length * 8), dane = (d, w, h, f, typ) => { const x = new THREE.DataTexture(d, w, h, f, typ); x.needsUpdate = true; return x; };
    const kratki = (x0, x1, z0, z1, f) => { const g = v => Math.max(0, Math.min(KRAT - 1, Math.floor((v + M.POL) / kr))); for (let j = g(z0); j <= g(z1); j++) for (let i = g(x0); i <= g(x1); i++) f(j * KRAT + i, (i + .5) * kr - M.POL, (j + .5) * kr - M.POL); };
    M.ulice.forEach((u, nr) => {
      t.set([u.x, u.z, u.kx, u.kz], nr * 4); t.set([u.jezdnia, u.dl, u.pol, u.zielen + 100 * u.pasy], (M.ulice.length + nr) * 4); const Z = u.pol + 17, X = Math.abs(u.kx) * (u.dl + 17) + Math.abs(u.kz) * Z, Y = Math.abs(u.kz) * (u.dl + 17) + Math.abs(u.kx) * Z;
      kratki(u.x - X, u.x + X, u.z - Y, u.z + Y, (k, x, z) => {
        const a = x - u.x, b = z - u.z, w = Math.abs(b * u.kx - a * u.kz), l = Math.abs(a * u.kx + b * u.kz) - u.dl; if (Math.max(w - Z, l - 17) > 0) return; let d = Math.max(w - u.jezdnia, l), v = nr + 1;
        for (let q = 0; q < 3; q++) if (d < od[k * 3 + q]) { [d, od[k * 3 + q]] = [od[k * 3 + q], d]; [v, id[k * 4 + q]] = [id[k * 4 + q], v]; }
      });
    });
    for (const b of M.bloki) { const X = b.rog.map(p => p[0]), Y = b.rog.map(p => p[1]), typ = b.rodzaj === 'park' ? 2 : b.rodzaj === 'plac' ? 3 : b.r < 610 && b.prosty ? 0 : 1; kratki(Math.min(...X) - 5, Math.max(...X) + 5, Math.min(...Y) - 5, Math.max(...Y) + 5, (k, x, z) => { let d = -1e9; b.rog.forEach((p, i) => { const q = b.rog[(i + 1) % b.rog.length]; d = Math.max(d, ((x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1])); }); if (d < 5 && d < ob[k]) { ob[k] = d; id[k * 4 + 3] = typ; } }); }
    for (const p of M.parkingi) kratki(p.x - p.a + 1, p.x + p.a - 1, p.z - p.b + 1, p.z + p.b - 1, k => { id[k * 4 + 3] = 4; });
    U.miU.value = dane(id, KRAT, KRAT, THREE.RGBAIntegerFormat, THREE.UnsignedShortType); U.miB.value = dane(t, M.ulice.length, 2, THREE.RGBAFormat, THREE.FloatType);
    const g = 256, bg = new Float32Array(g * g); for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) bg[j * g + i] = M.brzeg(((i + .5) / g * 2 - 1) * M.POL, ((j + .5) / g * 2 - 1) * M.POL);
    const tg = new THREE.DataTexture(Uint16Array.from(bg, THREE.DataUtils.toHalfFloat), g, g, THREE.RedFormat, THREE.HalfFloatType); tg.minFilter = tg.magFilter = THREE.LinearFilter; tg.needsUpdate = true; U.miG.value = tg;
  }
  /* ile nieba zasłaniają ściany: R na ziemi dookoła budynków, G na dachach dookoła wyższych części; liczone raz, bez karty */
  function zaciemnienie() {
    const n = 1024, kr = 2 * M.POL / n, d = new Uint8Array(n * n * 2);
    for (const p of M.czesci) {
      if (p.cienka || p.drobna) continue; const nad = p.y0 > 0 ? 1 : 0, zas = nad ? 7 : 13, sila = nad ? .5 : .62 * Math.min(1, .35 + (p.y1 - p.y0) / 40), x = p.x - M.SX + M.POL, z = p.z - M.SZ + M.POL;
      for (let j = Math.floor((z - p.oz - zas) / kr); j <= (z + p.oz + zas) / kr; j++) for (let i = Math.floor((x - p.ox - zas) / kr); i <= (x + p.ox + zas) / kr; i++) {
        const X = (i + .5) * kr - x, Z = (j + .5) * kr - z, o = Math.hypot(Math.max(0, Math.abs(X * p.kx + Z * p.kz) - p.a), Math.max(0, Math.abs(Z * p.kx - X * p.kz) - p.b)) / zas; if (o >= 1) continue; const k = (j * n + i) * 2 + nad, w = sila * (1 - o) ** 2 * 255; d[k] = nad ? Math.max(d[k], w) : 255 - (255 - d[k]) * (1 - w / 255);
      }
    }
    const t = new THREE.DataTexture(d, n, n, THREE.RGFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; U.miAo.value = t;
  }
  function plyta() {
    const { N, KROK, BOK: B, wys } = T, i0 = Math.round((M.SX - M.POL + B / 2) / KROK), j0 = Math.round((M.SZ - M.POL + B / 2) / KROK), C = 2 * M.POL / KROK, poz = [], nor = [], srodek = [], skraj = [], w = (i, j) => wys[j * N + i];
    for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) { const a = i0 + i, b = j0 + j, nx = w(a - 1, b) - w(a + 1, b), nz = w(a, b - 1) - w(a, b + 1), d = Math.hypot(nx, 2 * KROK, nz); poz.push(a * KROK - B / 2, w(a, b), b * KROK - B / 2); nor.push(nx / d, 2 * KROK / d, nz / d); }
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
      let mn = 1e9, mx = -1e9; for (let q = 0; q <= 5; q++) for (let p = 0; p <= 5; p++) { const v = M.brzeg((i + p / 5) * KROK - M.POL, (j + q / 5) * KROK - M.POL); mn = Math.min(mn, v); mx = Math.max(mx, v); }
      if (mx < -10) continue; const a = j * (C + 1) + i, d = a + 1, b = a + C + 1, e = b + 1; (mn > 55 ? srodek : skraj).push(a, b, d, b, e, d);
    }
    return [srodek, skraj].map(ind => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ind); g.computeBoundingSphere(); return g; });
  }
  /* Nawierzchnia miasta w punkcie q (metry od środka), gx i gy = krok między pikselami, gr = odległość od brzegu miasta. W czwartej liczbie: ile tu jezdni. */
  const NAWIERZCHNIA = `uniform highp usampler2D miU; uniform highp sampler2D miB; uniform sampler2D miG,miSzum;
/* jaka część piksela o szerokości w leży po ujemnej stronie granicy */
float miC(float d,float w){ return clamp(.5-d/max(w,.04),0.,1.); }
/* linia o połowie szerokości h: gdy jest cieńsza od piksela, blednie, zamiast się rwać */
float miLin(float x,float h,float w){ w=max(w,.04); return clamp((h+.5*w-abs(x))/w,0.,1.)*min(1.,2.*h/w); }
vec4 miGrunt(vec2 q,vec2 gx,vec2 gy,float gr){
 vec2 fw=abs(gx)+abs(gy); float fm=max(fw.x,fw.y); vec4 sz=textureGrad(miSzum,q/83.,gx/83.,gy/83.), sd=textureGrad(miSzum,q/611.,gx/611.,gy/611.), sm=textureGrad(miSzum,q/19.,gx/19.,gy/19.);
 uvec4 id=texelFetch(miU,ivec2(clamp((q+${M.POL}.)*${(KRAT / 2 / M.POL).toFixed(6)},0.,${KRAT - 1}.)),0);
 /* najbliższa ulica, odległość od następnej (skrzyżowanie) i od linii zabudowy */
 float J=1., naj=1e6, drugi=1e6, sc=1e6; vec2 os=vec2(0.), k0=vec2(1.,0.), g0=vec2(0.), kd=vec2(0.); vec4 b0=vec4(1.,1.,1.,100.);
 for(int k=0;k<3;k++){ uint i=k==0?id.x:k==1?id.y:id.z; if(i==0u) break; vec4 a=texelFetch(miB,ivec2(int(i)-1,0),0), b=texelFetch(miB,ivec2(int(i)-1,1),0); vec2 r=q-a.xy, n=vec2(-a.w,a.z); float al=dot(r,a.zw), ac=dot(r,n), w=abs(ac)-b.x, l=abs(al)-b.y, d=max(w,l); vec2 gd=w>l?n*sign(ac):a.zw*sign(al);
  J*=1.-miC(d,abs(dot(gx,gd))+abs(dot(gy,gd))); sc=min(sc,max(abs(ac)-b.z,l)); if(d<naj){ drugi=naj; kd=g0; naj=d; g0=gd; os=vec2(ac,al); k0=a.zw; b0=b; } else if(d<drugi){ drugi=d; kd=gd; } }
 float jez=1.-J, fa=abs(dot(gx,vec2(-k0.y,k0.x)))+abs(dot(gy,vec2(-k0.y,k0.x))), fl=abs(dot(gx,k0))+abs(dot(gy,k0)), pas=floor(b0.w*.01), zie=b0.w-100.*pas, t=abs(os.x)-zie, fd=max(abs(dot(gx,kd))+abs(dot(gy,kd)),.04);
 vec3 tra=vec3(.150,.200,.070)*(.55+.55*sz.r+.45*sd.g), traM=mix(vec3(.066,.088,.036),vec3(.105,.110,.055),sz.r)*(.35+.6*sm.g+.7*sd.g); float wolne=1.-miC(drugi-6.5,fd);
 /* asfalt: nierówny ton, łaty, ciemniejsze ślady kół, jaśniejsze skrzyżowania */
 vec3 asf=vec3(.086,.086,.084)*(.72+.34*sz.b+.22*sd.r);
 if(jez>.003){ asf*=1.-.16*smoothstep(.60,.63,textureLod(miSzum,floor(q/3.7)/29.,0.).g)*smoothstep(2.5,.8,fm); asf*=mix(1.,1.16,miC(drugi,fd));
  asf*=.93+.14*sm.g; float ln=fract(t/3.3), sl=abs(abs(ln-.5)*3.3-.85); if(t<pas*3.3) asf*=1.-.15*(1.-smoothstep(.15,.6,sl))*smoothstep(1.6,.5,fa)*wolne;
  /* pasy ruchu po 3,3 m, przerywane, przed skrzyżowaniem ciągłe */
  float nl=floor(t/3.3+.5), x=t-nl*3.3, prz=mix(miC(abs(fract(os.y/12.)-.5)*12.-2.,fl),.33,smoothstep(4.,9.,fl)), li=0.; prz=max(prz,miC(drugi-24.,fd));
  if(nl>.5&&nl<pas-.5||nl<.5&&zie<.5) li=miLin(x,.075,fa)*prz; else if(abs(nl-pas)<.5) li=miLin(x,.06,fa)*.55; else if(nl<.5) li=miLin(t-.35,.075,fa); li*=wolne;
  /* zebra i linia zatrzymania tylko przy skrzyżowaniach */
  float ze=miC(abs(drugi-3.4)-1.5,fd)*mix(miC(abs(fract(os.x)-.5)-.25,fa),.5,smoothstep(.4,1.,fa)); float st=miC(abs(drugi-6.)-.2,fd)*step(os.x*dot(k0,kd),0.)*step(t,pas*3.3);
  asf=mix(asf,vec3(.40),clamp(li+ze*.85+st*.9,0.,1.)*(.62+.38*sm.r)); }
 float ziel=zie>.5?miC(t+.25,fa)*(1.-miC(drugi-6.8,fd)):0.;
 /* chodnik spokojny i jasnoszary, krawężnik jako cienka jasna linia */
 vec3 cho=vec3(.205,.203,.197)*(.84+.18*sd.r+.14*sz.g); vec3 kw=mix(cho,vec3(.36,.355,.34),miLin(naj-.12,.14,fm)*.8);
 float tr=b0.x>19.?miC(abs(abs(os.x)-${(27).toFixed(1)}+(b0.x>21.?0.:3.))-1.6,fa)*(1.-miC(drugi-8.,fd)):0.;
 /* wnętrze kwartału: w centrum plac z betonu, dalej podwórka z trawą, parki ze ścieżką dookoła i jeden jasny plac */
 float wn=1.-miC(sc-.1,fm); uint typ=id.w; if(typ==0u) kw=mix(kw,vec3(.15,.149,.146)*(.8+.4*sz.r),wn); else if(typ==3u) kw=mix(kw,vec3(.27,.262,.245)*(.88+.2*sz.r)*(1.-.10*miLin(abs(fract(q.x/9.)-.5)*9.-4.4,.12,fw.x)-.10*miLin(abs(fract(q.y/9.)-.5)*9.-4.4,.12,fw.y)),wn);  else if(typ==4u){ /* parking: miejsca po 2,5 m, przejazd, miejsca */
  vec2 pk=(q+1250.)/4.882813; float r3=fract(pk.y/3.)*3.; vec3 pa=vec3(.085,.085,.083)*(.75+.5*sz.b); float mi=1.-miC(abs(r3-1.5)*4.882813-2.44,fw.y); pa=mix(pa,vec3(.36),miLin(abs(fract(q.x/2.5)-.5)*2.5-1.25,.06,fw.x)*mi*.8); kw=pa; }
 else tr=max(tr,wn*(typ==2u?1.-miC(abs(sc-8.5)-1.6,fm):1.));
 if(typ==2u&&wn>.5) kw=vec3(.30,.27,.22)*(.85+.3*sz.r);
 /* podwórka i ogrody: trawa z placykami, dojazdami i miejscami do parkowania */
 if(typ==1u){ float pl=smoothstep(.50,.56,sz.g*.7+sm.b*.3); kw=mix(kw,vec3(.155,.150,.138)*(.75+.5*sm.r),wn); tr*=1.-pl*.9*wn; }
 kw=mix(kw,traM,tr); vec3 c=mix(kw,asf,jez); c=mix(c,traM,ziel); float jm=jez*(1.-ziel);
 /* przy brzegu miasta chodniki i place przechodzą w trawę */
 if(gr<120.){ float k=mix(gr+(sz.r-.5)*34.+(sd.b-.5)*30.,gr-14.,jez); c=mix(tra,c,max(smoothstep(12.,70.,k),jm*smoothstep(-2.,14.,k))); }
 return vec4(c,jm); }`;
  /* Z daleka (piksel większy niż pół metra) nawierzchnia czyta się z gotowego obrazu z góry, narysowanego raz tym samym wzorem; bliżej liczy się dokładnie. */
  function obrazGruntu() {
    const n = 4096, cel = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2, colorSpace: THREE.SRGBColorSpace }), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mt = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: U, vertexShader: 'varying vec2 w; void main(){ w=position.xy; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `varying vec2 w;\n${NAWIERZCHNIA}\nvoid main(){ vec2 q=w*${M.POL}.; gl_FragColor=miGrunt(q,vec2(${(2 * M.POL / n).toFixed(4)},0.),vec2(0.,${(2 * M.POL / n).toFixed(4)}),texture2D(miG,q/${2 * M.POL}.+.5).r); }` });
    const o = new THREE.Mesh(g, mt), sc = new THREE.Scene(), kam = new THREE.Camera(), dawny = R.getRenderTarget(); o.frustumCulled = false; sc.add(o); R.setRenderTarget(cel); R.render(sc, kam); R.setRenderTarget(dawny); mt.dispose(); g.dispose(); U.miZ.value = cel.texture;
  }
  const matGrunt = brzeg => {
    const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); m.name = 'miasto: grunt' + (brzeg ? ', brzeg' : '');
    m.userData.bezOdbic = true;
    if (brzeg) Object.assign(m, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { aoWl: L.ao.U.aoWl });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 miP;').replace('#include <project_vertex>', `#include <project_vertex>\n miP=position.xz-vec2(${M.SX.toFixed(1)},${M.SZ.toFixed(1)});`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define LK_BEZMETALU
#define LK_PROSTE
#include <common>
uniform sampler2D miAo,miZ; uniform float aoWl; uniform float miSwieci; varying vec2 miP; float miR;
${NAWIERZCHNIA}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
 vec2 gx=dFdx(miP), gy=dFdy(miP), uG=miP/${2 * M.POL}.+.5; float miDal=smoothstep(.30,.45,min(length(gx),length(gy))), gr=${brzeg ? 'texture2D(miG,uG).r' : '999.'}; vec4 c=texture2D(miZ,uG);
 if(miDal<1.) c=mix(miGrunt(miP,gx,gy,gr),c,miDal); miR=mix(.93,.86,c.a);
${brzeg ? ` /* ulice kończą się poszarpanym brzegiem na prawdziwej łące */
 float k=mix(gr+(texture2D(miSzum,miP/83.).r-.5)*34.+(texture2D(miSzum,miP/611.).b-.5)*30.,gr-14.,c.a); diffuseColor.a=clamp(.5+k/max(max(abs(gx.x)+abs(gy.x),abs(gx.y)+abs(gy.y))*1.5,2.),0.,1.); if(diffuseColor.a<.03) discard;
` : ''} diffuseColor.rgb=c.rgb;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=miR;')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n if(aoWl>.5){ float z=1.-texture2D(miAo,miP/${2 * M.POL}.+.5).r; reflectedLight.indirectDiffuse*=z; reflectedLight.indirectSpecular*=z; }
 reflectedLight.indirectDiffuse*=1.+.6*miSwieci;`);
    };
    m.customProgramCacheKey = () => 'miasto-grunt' + brzeg; return m;
  };

  /* ---------- stojące samochody: najprostsze bryły w jednym poleceniu, tylko te w pobliżu kamery ---------- */
  const ZASIEG = 700;
  function samochody() {
    const poz = [], kol = [], ind = [], sc = (p, k) => { const od = poz.length / 3; for (const v of p) { poz.push(...v); kol.push(k, k, k); } ind.push(od, od + 1, od + 2, od, od + 2, od + 3); };
    /* bryła: dół a0 x c0 na wysokości y0, góra a1 x c1 na y1, przesunięcie góry do tyłu */
    const bryla = (a0, c0, y0, a1, c1, y1, s, bok, gora) => { const d = [[-a0, y0, -c0 + s], [a0, y0, -c0 + s], [a0, y0, c0 + s], [-a0, y0, c0 + s]], g = [[-a1, y1, -c1 + s], [a1, y1, -c1 + s], [a1, y1, c1 + s], [-a1, y1, c1 + s]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; sc([d[j], d[i], g[i], g[j]], bok); } sc([g[3], g[2], g[1], g[0]], gora); };
    sc([[-1, .04, 2.4], [1, .04, 2.4], [1, .04, -2.4], [-1, .04, -2.4]], .0); bryla(.9, 2.25, .28, .86, 2.18, .88, 0, 1, 1); bryla(.82, 1.35, .88, .66, .85, 1.46, .25, .07, .95);
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g0.setAttribute('color', new THREE.Float32BufferAttribute(kol, 3)); g0.setIndex(ind); const g = g0.toNonIndexed(); g.computeVertexNormals();
    const mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: 0 }); mt.name = 'miasto: samochody'; mt.userData.bezOdbic = true;
    mt.onBeforeCompile = s => { s.fragmentShader = 'varying vec2 miP;\n' + s.fragmentShader; s.vertexShader = 'varying vec2 miP;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n miP=instanceMatrix[3].xz-vec2(${M.SX.toFixed(1)},${M.SZ.toFixed(1)});\n transformed*=1.-smoothstep(${ZASIEG - 130}.,${ZASIEG - 30}.,distance(cameraPosition,instanceMatrix[3].xyz));`); }; mt.customProgramCacheKey = () => 'miasto-samochody';
    const BARWY = [[.62, .62, .61], [.62, .62, .61], [.40, .41, .42], [.40, .41, .42], [.17, .175, .18], [.17, .175, .18], [.03, .03, .032], [.03, .03, .032], [.03, .045, .12], [.26, .025, .02]], X = new V3(), Y = new V3(), Z = new V3();
    const l = M.auta.map(a => { const h = T.wysokosc(a.x, a.z); Y.set(T.wysokosc(a.x - 2, a.z) - T.wysokosc(a.x + 2, a.z), 4, T.wysokosc(a.x, a.z - 2) - T.wysokosc(a.x, a.z + 2)).normalize(); Z.set(-a.kx, 0, -a.kz); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); const s = .94 + .14 * T.los(a.n, 71); return { x: a.x, z: a.z, m: new THREE.Matrix4().makeBasis(X, Y, Z).scale(new V3(s, s, s)).setPosition(a.x, h, a.z).elements.slice(), b: BARWY[Math.floor(T.los(a.n, 70) * BARWY.length)] }; });
    const o = new THREE.InstancedMesh(g, mt, 4000); o.name = 'miasto: samochody'; o.count = 0; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(12000), 3); o.instanceColor.setUsage(THREE.DynamicDrawUsage); const sr = new V3(1e9, 0, 0);
    return { o, klatka(k) { if (Math.hypot(k.x - sr.x, k.z - sr.z) < 25) return; sr.copy(k); let n = 0; if (k.y < ZASIEG) for (const a of l) if (n < 4000 && (a.x - k.x) ** 2 + (a.z - k.z) ** 2 < ZASIEG * ZASIEG) { o.instanceMatrix.array.set(a.m, n * 16); o.instanceColor.array.set(a.b, n++ * 3); } o.count = n; o.visible = n > 0; for (const [a, w] of [[o.instanceMatrix, 16], [o.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; } } };
  }

  /* ---------- scena ---------- */
  const { g, kawalki, gB, kB, koniec0 } = bryly(), BLISKO = 380, DALEJ = 900, DALEKO = 3000, odl = (k, p) => Math.hypot(Math.max(0, k.min.x - p.x, p.x - k.max.x), Math.max(0, p.y - k.max.y), Math.max(0, k.min.z - p.z, p.z - k.max.z)), budynki = L.kawalkami(new THREE.Mesh(g, matBudynki), kawalki, (k, p) => { const d = odl(k, p); return k.drobne ? d < BLISKO : k.poziom === (d < DALEJ ? 0 : d < DALEKO ? 1 : 2); }); budynki.name = 'miasto: budynki'; Object.assign(budynki.userData, { kawalki, bryly: gB, kawalkiBryl: kB }); budynki.receiveShadow = true; budynki.renderOrder = -5.5;
  /* najpierw sama głębia, bez koloru: w gęstym mieście większość ścian zasłaniają inne, a drogi shader liczy się potem tylko dla tych, które widać */
  const glebia = L.kawalkami(new THREE.Mesh(gB, new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })), kB, (k, p) => p.y < 300 && odl(k, p) < DALEJ); glebia.name = 'miasto: sama glebia'; glebia.renderOrder = -7; glebia.matrixAutoUpdate = false; budynki.add(glebia);
  /* dawne, twarde cienie: do nich idzie cała siatka naraz */
  budynki.castShadow = true; budynki.onBeforeShadow = () => g.setDrawRange(0, koniec0);
  planUlic(); zaciemnienie(); const [srodek, skraj] = plyta(), grunt = new THREE.Mesh(srodek, matGrunt(false)), gruntB = new THREE.Mesh(skraj, matGrunt(true));
  for (const o of [grunt, gruntB]) { o.receiveShadow = true; o.renderOrder = -2; } const auta = samochody(); grupa.add(budynki, grunt, gruntB, auta.o); scena.add(grupa);
  U.miSzum.value = L.powierzchnie.tex;
  L.miasto = { grupa, budynki, grunt, gruntB, auta: auta.o, glebia, U, gotowe: wczytane, get wl() { return M.wl; }, get bezGrafik() { return bezGrafik; } };
  /* zanim dojdą grafiki, obrazu i tak nie widać, a karta budowałaby shadery miasta dwa razy */
  let gotowe = false; L.miasto.gotowe = wczytane.then(obrazGruntu); L.miasto.odslon = () => L.miasto.gotowe.then(() => { gotowe = true; grupa.visible = M.wl; });
  /* z pasa startowego cała nawierzchnia miasta mieści się w połowie piksela, więc wtedy wcale się nie rysuje */
  function widacGrunt(k) { const p = k.position, dx = Math.max(0, Math.abs(p.x - M.SX) - M.POL), dz = Math.max(0, Math.abs(p.z - M.SZ) - M.POL), d = Math.hypot(dx, dz), kat = Math.max(1, p.y) * (1 / Math.max(1, d) - 1 / (d + 2 * M.POL * 1.42)); grunt.visible = gruntB.visible = kat * R.domElement.height / (k.fov * Math.PI / 180) > .5; }
  L.efekty.dodaj('miasto', {
    wlacz(gra) { grupa.visible = gotowe; M.wlacz(true, gra.gramy || gra.stan.wLocie ? gra.stan.p : null); if (L.cienie) L.cienie.mapy.T.gotowa = false; },
    wylacz() { grupa.visible = false; M.wlacz(false); if (L.cienie) L.cienie.mapy.T.gotowa = false; },
    klatka(gra) { if (M.pomijane.size) M.pilnuj(gra.stan.p); auta.klatka(gra.kamera.position); widacGrunt(gra.kamera); U.miSwieci.value = L.chmury?.wl.zlota ? 1 : 0; },
  });
})();
