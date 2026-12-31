/* EFEKT „HDRI”: światło i odbicia z prawdziwych zdjęć nieba (Poly Haven, CC0; autorzy: modele/AUTORZY-MODELI.txt).
   Zdjęcia są przygotowane wcześniej i leżą w modele/hdri.js, osobno dla złotej godziny i dla dnia:
   - słońce ze zdjęcia stoi dokładnie tam, gdzie nasze, a jego kolor i siłę dostaje główne światło gry,
   - tarcza słońca jest z nieba wycięta, żeby nie świeciła dwa razy,
   - pod horyzontem zamiast obcej okolicy jest kolor naszej doliny.
   Shader jest w js/swiatlo.js. Światło nieba (sh) dostaje każdy materiał, a odbicia (mapa) tylko te, na których je widać.
   Widoczne niebo, słońce i chmury zostają bez zmian. */
(function () {
  const L = globalThis.LOT, { renderer: R, scena, swiat } = L.gra, m = L.materialy, BOK = 128;
  const nieba = {}, U = L.hdU;
  let wl = false;

  /* ---------- dane ---------- */
  function przygotuj(d) {
    const s = atob(d.mapa), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    const q = new Uint32Array(b.buffer), poziomy = []; let od = 0;
    for (let n = BOK; n >= 1; n /= 2) { const sciany = []; for (let i = 0; i < 6; i++, od += n * n) sciany.push(new THREE.DataTexture(q.subarray(od, od + n * n), n, n, THREE.RGBFormat, THREE.UnsignedInt5999Type)); poziomy.push({ image: sciany }); }
    const t = new THREE.CubeTexture(poziomy[0].image, THREE.CubeReflectionMapping, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, THREE.RGBFormat, THREE.UnsignedInt5999Type);
    t.mipmaps = poziomy.slice(1); t.generateMipmaps = false; t.needsUpdate = true; R.initTexture(t);
    /* stałe wzoru wchodzą do liczb od razu, w shaderze zostaje samo dodawanie */
    const k = [.282095, .488603, .488603, .488603, 1.092548, 1.092548, .315392, 1.092548, .546274];
    return { mapa: t, moc: d.moc, slonce: new THREE.Color(...d.slonce), sh: k.map((w, i) => new THREE.Vector3().fromArray(d.sh, i * 3).multiplyScalar(w)) };
  }
  const gotowe = new Promise((ok, zle) => {
    const v = globalThis.LOT_WERSJE?.hdri, s = document.createElement('script'); s.src = 'modele/hdri.js' + (v ? '?v=' + v : ''); s.onload = () => { s.remove(); ok(); }; s.onerror = () => zle(new Error('Brak pliku modele/hdri.js')); document.head.append(s);
  }).then(() => { const D = globalThis.LOT_MODELE.hdri; delete globalThis.LOT_MODELE.hdri; for (const n in D) nieba[n] = przygotuj(D[n]); swiatlo(); }).catch(e => { console.error(e); });

  /* ---------- światło ---------- */
  function swiatlo() {
    const N = nieba[L.chmury?.wl.zlota ? 'zlota' : 'dzien'], tak = wl && !!N; if (N) { U.hdMapa.value = N.mapa; U.hdS.value = N.sh; }
    U.hdWl.value = tak ? 1 : 0; if (L.roughness) L.roughness.U.mrNiebo.value = tak ? 0 : 1;
    if (tak) { swiat.slonce.color.copy(N.slonce); swiat.slonce.intensity = N.moc; }
  }

  /* ---------- dołączanie do materiałów ---------- */
  const oplecione = new Set(), BEZ_ODBIC = new Set([m.teren, m.drzewa]);
  function oplec(mat, odbicia) {
    if (!mat || oplecione.has(mat) || mat === m.chmury || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial)) return; oplecione.add(mat);
    const przed = mat.onBeforeCompile, klucz = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = function (s, r) { przed.call(mat, s, r); Object.assign(s.uniforms, U); if (odbicia) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#define HD_MAPA\n#include <common>'); };
    mat.customProgramCacheKey = () => klucz() + '|hdri' + (odbicia ? '-mapa' : ''); mat.needsUpdate = true;
  }
  function oplecWszystko() {
    for (const [stary, x] of L.powierzchnie.nowe) oplec(x, !BEZ_ODBIC.has(stary));
    const drzewa = L.znajdz('drzewa: modele'); drzewa?.children.forEach(o => oplec(o.material, false));
    scena.traverse(o => { if (o.isMesh) for (const x of [o.material].flat()) oplec(x, !BEZ_ODBIC.has(x) && !x.userData.bezOdbic); });
  }
  let licznik = 0;
  function przelacz(tak) { wl = tak; oplecWszystko(); if (tak) swiatlo(); else { swiatlo(); L.chmury?.ustawSwiatlo(L.chmury.wl.zlota); } }
  L.hdri = { U, nieba, gotowe, oplecione, swiatlo, oplecWszystko, get wl() { return wl; } };
  L.efekty.dodaj('hdri', { wlacz() { przelacz(true); }, wylacz() { przelacz(false); }, klatka() { if (licznik++ % 20 === 0) oplecWszystko(); } });
})();
