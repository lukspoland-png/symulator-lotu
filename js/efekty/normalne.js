/* EFEKT: normal mapy. Drobne nierówności reagują na światło, kształt terenu i budynków się nie zmienia.
   Tekstura normalnych powstaje przy starcie z tych samych kanałów co szum (js/efekty/szum.js), a shadery powierzchni są tam,
   w polach "norm". Każda skala ma swój zasięg: dalej karta nie czyta tekstury wcale, a mipmapy wygładzają przejście.
   F-22, wieża i drzewa mają własne normal mapy od autorów i zawsze ich używają; hangar nie miał, więc dostaje mapę
   zrobioną z jego własnej tekstury (jasne grzbiety blachy wypukłe, fugi cegieł wklęsłe). */
(function () {
  const L = globalThis.LOT, P = L.powierzchnie, B = P.BOK;

  function tekstura() {
    const [R, , Z, A] = P.wysokosci, H = R.map((v, i) => v + .28 * Z[i]), dane = new Uint8Array(B * B * 4), w = B - 1;
    [[H, 0], [A, 2]].forEach(([h, k]) => {
      const gx = new Float32Array(B * B), gy = new Float32Array(B * B); let s = 0;
      for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const i = y * B + x; gx[i] = h[y * B + (x + 1 & w)] - h[y * B + (x - 1 & w)]; gy[i] = h[(y + 1 & w) * B + x] - h[(y - 1 & w) * B + x]; s += gx[i] ** 2 + gy[i] ** 2; }
      const skala = 127 * .27 / Math.sqrt(s / 2 / (B * B)), b = v => 127 + Math.max(-127, Math.min(127, Math.round(v * skala)));
      for (let i = 0; i < B * B; i++) { dane[i * 4 + k] = b(gx[i]); dane[i * 4 + k + 1] = b(gy[i]); }
    });
    const t = new THREE.DataTexture(dane, B, B, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  /* hangar: wysokość = jasność jego tekstury bez dużych plam (różnica względem rozmytego otoczenia) */
  function normalneZKoloru(mapa) {
    const o = mapa.image, S = o.width, W = o.height, c = document.createElement('canvas'); c.width = S; c.height = W;
    const x2 = c.getContext('2d', { willReadFrequently: true }); x2.drawImage(o, 0, 0); const d = x2.getImageData(0, 0, S, W), p = d.data;
    const j = new Float32Array(S * W), wys = new Float32Array(S * W), O = 6; for (let i = 0; i < j.length; i++) j[i] = (p[i * 4] * .3 + p[i * 4 + 1] * .59 + p[i * 4 + 2] * .11) / 255;
    for (let y = 0; y < W; y++) for (let x = 0; x < S; x++) { let s = 0, n = 0; for (let k = -O; k <= O; k++) { s += j[y * S + (x + k + S) % S] + j[Math.min(W - 1, Math.max(0, y + k)) * S + x]; n += 2; } wys[y * S + x] = Math.max(-.12, Math.min(.12, j[y * S + x] - s / n)); }
    for (let y = 0; y < W; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, gx = (wys[y * S + (x + 1) % S] - wys[y * S + (x - 1 + S) % S]) * 5, gy = (wys[Math.min(W - 1, y + 1) * S + x] - wys[Math.max(0, y - 1) * S + x]) * 5, l = 1 / Math.hypot(gx, gy, 1);
      p[i * 4] = 127.5 - gx * l * 127.5; p[i * 4 + 1] = 127.5 - gy * l * 127.5; p[i * 4 + 2] = 127.5 + l * 127.5; p[i * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(new Uint8Array(p.buffer), S, W, THREE.RGBAFormat); t.wrapS = mapa.wrapS; t.wrapT = mapa.wrapT;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  let wlaczone = false, hangary = null;
  /* modele wczytują się chwilę po starcie, dlatego hangarów szukamy, aż się pojawią */
  function znajdzHangary(g) {
    const l = []; g.scena.traverse(o => { if (o.isMesh && o.material.name === 'hangar') l.push(o); }); if (!l.length) return;
    const stary = l[0].material, nowy = stary.clone(); nowy.name = 'hangar: normalne'; nowy.normalMap = normalneZKoloru(stary.map); nowy.normalScale.set(1, 1); hangary = { l, stary, nowy }; pokazHangary(); rozgrzej(g);
  }
  const pokazHangary = () => { if (hangary) for (const o of hangary.l) o.material = wlaczone ? hangary.nowy : hangary.stary; };

  /* shadery wszystkich kombinacji przełączników budowane po cichu, jeden po drugim, żeby przełączanie w locie nie przycinało gry */
  async function rozgrzej(g) {
    await L.efekty.prosba;   /* dopiero gdy gracz otworzy panel efektów */
    const siatki = [...P.warianty(), new THREE.Mesh(hangary.l[0].geometry, hangary.nowy), new THREE.Mesh(hangary.l[0].geometry, hangary.stary)];
    for (const s of siatki) { const scena = new THREE.Scene(); scena.add(s); try { await g.renderer.compileAsync(scena, g.kamera, g.scena); } catch (e) { console.error(e); return; } }
    g.shaderyGotowe = true;
  }

  P.normT.value = tekstura(); P.wysokosci = null;
  let licznik = 0;
  L.efekty.dodaj('normalne', {
    wlacz() { wlaczone = true; P.ustaw('norm', true); pokazHangary(); },
    wylacz() { wlaczone = false; P.ustaw('norm', false); pokazHangary(); },
    klatka(g, dt) { P.czas.value = (P.czas.value + dt) % 3600; if (!P.szum) P.sortuj(g); if (!hangary && licznik++ % 10 === 0) znajdzHangary(g); },
  });
})();
