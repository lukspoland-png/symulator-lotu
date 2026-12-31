/* EFEKT „Ambient occlusion”: łagodnie ciemniejsze styki, szczeliny i zakamarki.
   Zaciemnienie jest policzone raz, wcześniej, i leży w pliku modele/zaciemnienie.js: dla samolotu, hangarów, wieży i kokpitu
   osobna wartość w każdym punkcie siatki (tam, gdzie cień się zmienia, siatka jest gęstsza), a dla ziemi małe mapy.
   Przyciemnia tylko światło nieba, nigdy słońce, więc nie dubluje miękkich cieni. Nic nie liczy się na cały ekran: nie ma ziarna,
   nic nie pływa przy ruchu kamery i nie ma poświaty na tle nieba.
   Zasięg: samolot 0,9 m, budynki 3 m, kokpit 8 cm, pnie drzew i lampy kilkadziesiąt cm do 2 m. */
(function () {
  const L = globalThis.LOT, gra = L.gra, { scena, kamera, swiat } = gra, T = L.teren, V3 = THREE.Vector3;
  let wl = false;
  const PUSTA = new THREE.DataTexture(new Uint8Array(4), 1, 1); PUSTA.needsUpdate = true;
  const U = { aoWl: { value: 0 }, aoSam: { value: PUSTA }, aoBud: { value: PUSTA }, aoM: { value: new THREE.Matrix4() }, aoW: { value: new THREE.Vector4() }, aoP: { value: new THREE.Vector4(1, 0, 0, 0) }, aoB: { value: new THREE.Vector4(0, 0, 1, 1) } };

  /* ---------- shader: aoZ = ile nieba zasłonięte (0-1) ---------- */
  const SILA = { ziemia: .80, samolot: .62, budynek: .72, kokpit: .70, drzewo: .55, sciana: .5 };
  const KLASY = {
    /* ziemia: plama pod samolotem jedzie z nim i blednie z wysokością; mapa przy budynkach stoi w miejscu */
    ziemia: { gdzie: 1, glob: 'uniform sampler2D aoSam,aoBud; uniform mat4 aoM; uniform vec4 aoW,aoP,aoB;', kod: `vec2 u=(aoM*vec4(aoG,1.)).xz*aoP.xy+.5; if(aoP.z>0.&&u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) aoZ=dot(texture2D(aoSam,u),aoW);
 u=(aoG.xz-aoB.xy)*aoB.zw; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.&&aoG.y<2.) aoZ=max(aoZ,texture2D(aoBud,u).r);` },
    samolot: { atr: 1 }, budynek: { atr: 1 }, kokpit: { atr: 1 },
    drzewo: { wys: 1 },
    sciana: { gdzie: 1, kod: 'aoZ=1.-smoothstep(0.,3.,aoG.y); aoZ*=aoZ;' },
  };
  const oplecione = new Set();
  function oplec(mat, kl) {
    if (!mat || oplecione.has(mat) || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial) || mat === L.materialy.chmury) return; oplecione.add(mat);
    const przed = mat.onBeforeCompile, klucz = mat.customProgramCacheKey.bind(mat), K = KLASY[kl], v = K.gdzie ? 'vec3 aoG' : 'float aoV';
    mat.onBeforeCompile = function (s, r) {
      przed.call(mat, s, r); Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying ${v};${K.atr ? ' attribute float zacienie;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${K.atr ? 'aoV=zacienie;' : K.wys ? 'aoV=1.-smoothstep(.0,.11,position.y); ' : 'aoG=(modelMatrix*vec4(transformed,1.)).xyz;'}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying ${v}; uniform float aoWl; ${K.glob || ''}`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n{ float aoZ=${K.gdzie ? '0.' : 'aoV'}; ${K.kod || ''} aoZ=1.-${SILA[kl].toFixed(2)}*aoWl*clamp(aoZ,0.,1.); reflectedLight.indirectDiffuse*=aoZ;\n#ifdef STANDARD\n reflectedLight.indirectSpecular*=aoZ;\n#endif\n }`);
    };
    mat.customProgramCacheKey = () => klucz() + '|ao-' + kl; mat.needsUpdate = true;
  }
  const ZIEMIA = ['teren', 'beton', 'asfalt', 'farba'].map(n => L.materialy[n]), SCIANY = ['sciana', 'okna'].map(n => L.materialy[n]);
  function oplecWszystko() {
    for (const [stary, w] of L.powierzchnie.nowe) { const kl = ZIEMIA.includes(stary) ? 'ziemia' : SCIANY.includes(stary) ? 'sciana' : null; if (kl) oplec(w, kl); }
    const galaz = (o, kl) => o?.traverse(x => { if (x.isMesh && !x.material.transparent) oplec(x.material, kl); });
    galaz(L.znajdz('odrzutowiec: model'), 'samolot'); galaz(L.znajdz('lotnisko: modele'), 'budynek'); galaz(L.kokpit3d?.grupa, 'kokpit');
    L.znajdz('drzewa: modele')?.children.forEach(o => oplec(o.material, 'drzewo'));
  }

  /* ---------- siatki z zaciemnieniem ---------- */
  const bajty = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }, b16 = t => new Uint16Array(bajty(t).buffer);
  const zamiany = [];   /* [siatka, dawna geometria, nowa] dla tego, co nie zmienia kształtu przy zmianie kamery */
  function gesta(pelna, [, zrodla, srodki, cien, ind]) {
    zrodla = b16(zrodla); srodki = b16(srodki); cien = bajty(cien); const n0 = zrodla.length, n = cien.length, g = new THREE.BufferGeometry();
    for (const [nazwa, a] of Object.entries(pelna.attributes)) {
      const s = a.itemSize, t = new Float32Array(n * s); for (let i = 0; i < n0; i++) for (let j = 0; j < s; j++) t[i * s + j] = a.array[zrodla[i] * s + j];
      for (let i = n0, k = 0; i < n; i++, k += 2) for (let j = 0; j < s; j++) t[i * s + j] = (t[srodki[k] * s + j] + t[srodki[k + 1] * s + j]) / 2;
      g.setAttribute(nazwa, new THREE.BufferAttribute(t, s));
    }
    g.setAttribute('zacienie', new THREE.BufferAttribute(cien, 1, true)); return g.setIndex(new THREE.BufferAttribute(b16(ind), 1));
  }
  const siatki = (o, l = []) => { o.traverse(x => { if (x.isMesh && (x.material.isMeshStandardMaterial || x.material.isMeshLambertMaterial)) l.push(x); }); return l; };
  const pasuje = (l, spis) => l.length === spis?.length && l.every((o, i) => (o.userData.pelna || o.geometry).attributes.position.count === spis[i][0]);
  /* wywoływane raz, gdy modele są gotowe */
  function modele(jet, lot, D) {
    const l = siatki(jet); if (pasuje(l, D.jet)) l.forEach((o, i) => { o.userData.zewAO = gesta(o.userData.pelna || o.geometry, D.jet[i]); }); else console.warn('zaciemnienie nie pasuje do samolotu');
    const wspolne = new Map();
    for (const b of lot.children) { const q = siatki(b), spis = [D.hangar, D.wieza].find(s => pasuje(q, s)); if (spis) q.forEach((o, i) => { const k = o.userData.pelna || o.geometry; if (!wspolne.has(k)) wspolne.set(k, gesta(k, spis[i])); zamiany.push([o, o.geometry, wspolne.get(k)]); }); else console.warn('zaciemnienie nie pasuje do budynku'); }
    if (L.kokpit3d) { const q = siatki(L.kokpit3d.grupa); if (pasuje(q, D.kokpit)) q.forEach((o, i) => zamiany.push([o, o.geometry, gesta(o.geometry, D.kokpit[i])])); else console.warn('zaciemnienie nie pasuje do kokpitu'); }
    mapy(D.ziemia); zbudujPlamy(); podmien();
  }
  function podmien() { for (const [o, a, b] of zamiany) { o.geometry = wl ? b : a; o.userData.lekka = a; } if (plamy) plamy.visible = wl; }

  /* ---------- mapy na ziemi ---------- */
  function mapy(Z) {
    const tekst = (d, w, h, f) => { const t = new THREE.DataTexture(d, w, h, f); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    const j = Z.jet; U.aoSam.value = tekst(bajty(j.d), j.sz, j.wy, THREE.RGBAFormat); U.aoP.value.set(1 / (j.sz * j.kr), 1 / (j.wy * j.kr), 1, 0);
    /* budynki: jedna mapa płyty postojowej, 0,4 m na punkt; terminal to prosty prostopadłościan, więc liczy się go wprost */
    const kr = .4, x0 = 288, x1 = 374, z0 = -300, z1 = 306, w = Math.ceil((x1 - x0) / kr), h = Math.ceil((z1 - z0) / kr), d = new Uint8Array(w * h);
    for (const b of T.budynki) {
      if (b.rodzaj === 'terminal') { for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) { const x = Math.abs(x0 + (i + .5) * kr - b.x) - b.s / 2, z = Math.abs(z0 + (k + .5) * kr - b.z) - b.g / 2, o = Math.hypot(Math.max(x, 0), Math.max(z, 0)), a = o < 3.5 ? .5 * (1 - o / 3.5) ** 2 : 0; d[k * w + i] = Math.max(d[k * w + i], a * 255); } continue; }
      const m = Z[b.rodzaj], q = m.b ||= bajty(m.d), px = Math.round((b.x - m.sz * m.kr / 2 - x0) / kr), pz = Math.round((b.z - m.wy * m.kr / 2 - z0) / kr);
      for (let k = 0; k < m.wy; k++) for (let i = 0; i < m.sz; i++) { const X = px + i, Y = pz + k; if (X >= 0 && Y >= 0 && X < w && Y < h) d[Y * w + X] = Math.max(d[Y * w + X], q[k * m.sz + i]); }
    }
    for (let i = 0; i < w; i++) d[i] = d[(h - 1) * w + i] = 0; for (let k = 0; k < h; k++) d[k * w] = d[k * w + w - 1] = 0;
    U.aoBud.value = tekst(d, w, h, THREE.RedFormat); U.aoB.value.set(x0, z0, 1 / (w * kr), 1 / (h * kr));
  }

  /* ---------- plamy przy pniach i lampach: małe kółka na ziemi, tylko blisko kamery, w oddali płynnie znikają ---------- */
  const DALEKO = 190; let plamy = null, spis = []; const srodek = new V3(1e9, 0, 0);
  function zbudujPlamy() {
    const Y = new V3(0, 1, 0), n = new V3(), q = new THREE.Quaternion();
    const dodaj = (x, y, z, r, sila) => { n.set(T.wysokosc(x - 1, z) - T.wysokosc(x + 1, z), 2, T.wysokosc(x, z - 1) - T.wysokosc(x, z + 1)).normalize(); spis.push({ x, z, M: new THREE.Matrix4().compose(new V3(x, y, z).addScaledVector(n, .03), q.setFromUnitVectors(Y, n), new V3(r, sila, r)) }); };
    for (const t of T.drzewa) dodaj(t.x, T.wysokosc(t.x, t.z), t.z, Math.min(2.4, Math.max(1, t.w * .13)), .42);
    { const w = spis.flatMap((t, i) => T.drzewa[i]?.miasto ? [[t, t.M, T.drzewa[i]]] : []), ZERO = new THREE.Matrix4().makeScale(0, 0, 0); T.miasto.drzewa(tak => { for (const [t, M, d] of w) t.M = T.miasto.widac(d, tak) ? M : ZERO; srodek.x = 1e9; }); }
    const M = new THREE.Matrix4(), p = new V3(); swiat.lotnisko.traverse(o => { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); p.setFromMatrixPosition(M); dodaj(p.x, 0, p.z, .62, .38); } });
    const g = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    plamy = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
      vertexShader: `varying vec2 u; varying float s; void main(){ u=position.xz; vec4 p=instanceMatrix*vec4(position.x,0.,position.z,1.); s=length(instanceMatrix[1].xyz)*(1.-smoothstep(${(DALEKO * .45).toFixed(1)},${(DALEKO * .9).toFixed(1)},distance(p.xyz,cameraPosition))); gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: 'varying vec2 u; varying float s; void main(){ float f=1.-clamp(length(u),0.,1.); f=f*f*(3.-2.*f); gl_FragColor=vec4(vec3(1.-s*f),1.); }',
    }), 700); plamy.name = 'plamy przy pniach'; plamy.count = 0; plamy.frustumCulled = false; plamy.renderOrder = 4.9; plamy.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scena.add(plamy);
  }
  function klatka(g) {
    const s = g.stan, ob = g.samolot.obiekt, k = kamera.position;
    /* plama pod samolotem: układ samolotu, ale tylko kierunek lotu, bez przechyłu */
    const h = s.p.y - L.dane.kolaY - Math.max(T.wysokosc(s.p.x, s.p.z), T.WODA), P = [0, .5, 1.2, 2.4], W = [0, 0, 0, 0], jest = !s.rozbity && !!g.samolot.gotowy && h < 6;
    if (jest) { const a = Math.max(0, h); let i = 0; while (i < 3 && a > P[i + 1]) i++; if (i < 3) { const t = (a - P[i]) / (P[i + 1] - P[i]); W[i] = 1 - t; W[i + 1] = t; } else W[3] = Math.max(0, 1 - (a - 2.4) / 3); }
    U.aoP.value.z = jest ? 1 : 0; U.aoW.value.fromArray(W); if (jest) { osX.set(0, 0, 1).applyQuaternion(ob.quaternion); U.aoM.value.makeRotationY(Math.atan2(osX.x, osX.z)).setPosition(s.p.x, 0, s.p.z).invert(); }
    if (plamy && Math.hypot(k.x - srodek.x, k.z - srodek.z) > 15) { srodek.copy(k); let n = 0; for (const t of spis) if (n < 700 && (t.x - k.x) ** 2 + (t.z - k.z) ** 2 < DALEKO * DALEKO) plamy.setMatrixAt(n++, t.M); plamy.count = n; plamy.instanceMatrix.needsUpdate = true; }
    if (licznik++ % 20 === 0) oplecWszystko(); if (plamy) plamy.visible = !!g.samolot.gotowy;
  }
  let licznik = 0; const osX = new V3();
  function przelacz(tak) { wl = tak; U.aoWl.value = tak ? 1 : 0; oplecWszystko(); podmien(); gra.samolot.gotowy?.odswiez?.(); }
  const siega = k => { const [x, z, w, g] = U.aoB.value.toArray(); return k.max.x > x && k.min.x < x + 1 / w && k.max.z > z && k.min.z < z + 1 / g; };
  L.ao = { siega, oplecione, U, SILA, modele, oplecWszystko, get wl() { return wl; } };
  L.efekty.dodaj('ao', { wlacz() { przelacz(true); }, wylacz() { przelacz(false); }, klatka });
})();
