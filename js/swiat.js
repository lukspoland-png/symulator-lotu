/* ŚWIAT: niebo, słońce, teren, woda, drzewa, chmury i lotnisko z prostych kształtów. */
(function () {
  const L = globalThis.LOT, T = L.teren;

  /* wszystkie materiały sceny w jednym miejscu; przyszłe efekty podmieniają je tutaj */
  const mat = (kolor, szorstkosc = .9, reszta) => new THREE.MeshStandardMaterial({ color: kolor, roughness: szorstkosc, metalness: 0, ...reszta });
  const nakladka = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });
  const m = L.materialy = {
    teren: mat(0xffffff, 1, { vertexColors: true }),
    woda: mat(0x2b5d78, .35),
    beton: mat(0x8d9192, .95, nakladka(1)),
    asfalt: mat(0x3f4245, .95, nakladka(2)),
    farba: mat(0xe9e9e4, .8, nakladka(3)),
    drzewa: mat(0xffffff, 1, { vertexColors: true }),
    chmury: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a97a3 }),
    sciana: mat(0xb9bec0), blacha: mat(0x7c8a90, .7), brama: mat(0x4d5a61, .8), okna: mat(0x1c2d38, .25), czerwony: mat(0xc23b2a, .8),
    lampaBiala: new THREE.MeshBasicMaterial({ color: 0xfff3cf }), lampaZielona: new THREE.MeshBasicMaterial({ color: 0x3dff7c }), lampaCzerwona: new THREE.MeshBasicMaterial({ color: 0xff4030 }),
    kadlub: mat(0x8f9ba3, .55), kadlubCiemny: mat(0x56616a, .6), dysza: mat(0x33373a, .5, { metalness: .6 }), szyba: mat(0x18303c, .15, { transparent: true, opacity: .72 }),
    opona: mat(0x1a1a1a), golen: mat(0xd5d8d8, .5), kabina: mat(0x22282c, .9), plomien: new THREE.MeshBasicMaterial({ color: 0xffa24a, transparent: true, opacity: .8, depthWrite: false }),
  };

  function kolorSiatki(g, kolor) {
    const c = new THREE.Color(kolor), n = g.attributes.position.count, t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(t, i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(t, 3));
  }

  /* Wiele kawałków jednej siatki narysowanych jednym poleceniem: tylko te w kadrze, od najbliższego, żeby stoki
     zasłonięte przez inne nie były liczone; ktore(k) może część pominąć. kawalki = [{ start, ile, min, max }], start i ile w numerach trójkątów (indeksach). */
  const plaszczyzny = new THREE.Frustum(), PV = new THREE.Matrix4(), pudlo = new THREE.Box3();
  L.kawalkami = function (siatka, kawalki, ktore) {
    const widac = kawalki.map(k => ({ k, start: k.start, ile: k.ile, min: k.min, max: k.max, d: 0 })), lista = [], starty = new Int32Array(kawalki.length), ile = new Int32Array(kawalki.length); let reszta = 0, ext;
    siatka.frustumCulled = false;
    siatka.onBeforeRender = (R, sc, kam, g) => {
      const p = kam.matrixWorld.elements; plaszczyzny.setFromProjectionMatrix(PV.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse)); lista.length = 0;
      const nr = R.info.render.frame;
      /* to, czy kawałek jest w kadrze, liczy się raz na obraz, choć siatek z tych samych kawałków jest kilka */
      for (const k of widac) { const w = k.k; if (w.obraz !== nr) { w.obraz = nr; pudlo.min = k.min; pudlo.max = k.max; w.widac = plaszczyzny.intersectsBox(pudlo); } if (w.widac && (!ktore || ktore(w, kam.position))) { k.d = ((k.min.x + k.max.x) / 2 - p[12]) ** 2 + ((k.min.z + k.max.z) / 2 - p[14]) ** 2; lista.push(k); } }
      lista.sort((a, b) => a.d - b.d); g.setDrawRange(lista.length ? lista[0].start : 0, lista.length ? lista[0].ile : 0); reszta = Math.max(0, lista.length - 1);
      for (let i = 0; i < reszta; i++) { starty[i] = lista[i + 1].start * 4; ile[i] = lista[i + 1].ile; }
    };
    /* pierwszy kawałek narysowało Three.js; program, wartości i siatka są jeszcze podpięte, więc reszta idzie jednym poleceniem */
    siatka.onAfterRender = R => {
      if (!reszta) return; const gl = R.getContext(); ext ??= gl.getExtension('WEBGL_multi_draw');
      if (ext) ext.multiDrawElementsWEBGL(gl.TRIANGLES, ile, 0, gl.UNSIGNED_INT, starty, 0, reszta); else for (let i = 0; i < reszta; i++) gl.drawElements(gl.TRIANGLES, ile[i], gl.UNSIGNED_INT, starty[i]);
    };
    return siatka;
  };

  /* Wiele ruchomych części w jednej siatce, do przebiegów bez koloru (głębia, cień, sylwetka): jedno polecenie zamiast kilkudziesięciu.
     lista = [{ o, g }]: część i jej geometria; material dostaje cz[numer części] = położenie części (w układzie kamery, gdy widok). */
  L.razem = function (lista, material, widok) {
    const czesci = [], numer = new Map(), poz = [], nr = [], ind = [];
    for (const { o, g } of lista) {
      if (!numer.has(o.parent)) { numer.set(o.parent, czesci.length); czesci.push(o); }
      const p = g.attributes.position, i = g.index, od = poz.length / 3, n = numer.get(o.parent);
      for (let k = 0; k < p.count; k++) { poz.push(p.getX(k), p.getY(k), p.getZ(k)); nr.push(n); }
      for (let k = 0, ile = i ? i.count : p.count; k < ile; k++) ind.push(od + (i ? i.getX(k) : k));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('czesc', new THREE.Float32BufferAttribute(nr, 1)); g.setIndex(ind);
    const mt = material.clone(), cz = czesci.map(() => new THREE.Matrix4()); mt.uniforms = { ...material.uniforms, cz: { value: cz } }; mt.defines = { ...material.defines, CZESCI: czesci.length };
    const s = new THREE.Mesh(g, mt); s.frustumCulled = false;
    s.onBeforeRender = (R, sc, kam) => { czesci.forEach((o, i) => widok ? cz[i].multiplyMatrices(kam.matrixWorldInverse, o.matrixWorld) : cz[i].copy(o.matrixWorld)); mt.uniformsNeedUpdate = true; };
    return s;
  };
  /* części modeli dochodzą do sceny raz, więc raz znalezionej nie trzeba szukać w każdej klatce */
  const znalezione = {}; L.znajdz = n => znalezione[n] ??= L.gra.scena.getObjectByName(n);

  function zbudujTeren() {
    const grupa = new THREE.Group(); grupa.name = 'teren';
    const { N, SEG, KROK, BOK, wys } = T, w = (i, j) => wys[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
    /* kawałki po 1,5 km (mniej terenu poza kadrem) i bez trójkątów, które w całości leżą pod wodą: obraz jest ten sam, karta ma mniej pracy */
    const CZ = 12, c = new THREE.Color(), trawa = new THREE.Color(0x6f8a45), laka = new THREE.Color(0x93995a), las = new THREE.Color(0x3f5d33), skala = new THREE.Color(0x77716a), snieg = new THREE.Color(0xf2f5f8), piach = new THREE.Color(0xb9aa7c), czesci = [], kawalki = [];
    for (let cj = 0; cj < SEG; cj += CZ) for (let ci = 0; ci < SEG; ci += CZ) {
      const n = CZ + 1, poz = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), kol = new Float32Array(n * n * 3), ind = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = ci + i, b = cj + j, k = (j * n + i) * 3, h = w(a, b), x = a * KROK - BOK / 2, z = b * KROK - BOK / 2;
        poz[k] = x; poz[k + 1] = h; poz[k + 2] = z;
        const nx = w(a - 1, b) - w(a + 1, b), nz = w(a, b - 1) - w(a, b + 1), d = Math.hypot(nx, 2 * KROK, nz);
        nor[k] = nx / d; nor[k + 1] = 2 * KROK / d; nor[k + 2] = nz / d;
        const plamy = T.warstwy(x / 900 + 70, z / 900 + 31, 2), stok = 1 - nor[k + 1];
        c.copy(trawa).lerp(laka, T.gladko(.35, .7, T.szum(x / 420, z / 420)))
          .lerp(las, T.gladko(.47, .56, plamy) * T.gladko(200, 600, Math.max(Math.abs(x), Math.abs(z) - 6000)))
          .lerp(skala, Math.max(T.gladko(.09, .2, stok), T.gladko(520, 800, h)))
          .lerp(snieg, T.gladko(800, 960, h + 120 * T.szum(x / 300, z / 300)))
          .lerp(piach, 1 - T.gladko(-9, -4, h));
        c.toArray(kol, k);
      }
      const pod = (...k) => k.every(q => poz[q * 3 + 1] < T.WODA - .5);
      for (let j = 0; j < CZ; j++) for (let i = 0; i < CZ; i++) { const a = j * n + i, d = a + 1, b = a + n, e = b + 1; if (!pod(a, b, d)) ind.push(a, b, d); if (!pod(b, e, d)) ind.push(b, e, d); }
      if (!ind.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(poz, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(kol, 3)); g.setIndex(ind);
      g.computeBoundingBox();
      /* płaski = na pewno sama trawa i las: bez stromizn, bez plaży i poniżej skał */
      let plaski = g.boundingBox.min.y >= -1 && g.boundingBox.max.y <= 330; for (let k = 1; k < nor.length; k += 3) if (nor[k] < .9651) plaski = false;
      kawalki.push({ plaski, start: kawalki.length ? kawalki.at(-1).start + kawalki.at(-1).ile : 0, ile: ind.length, min: g.boundingBox.min, max: g.boundingBox.max }); czesci.push(g);
    }
    const s = new THREE.Mesh(THREE.mergeGeometries(czesci), m.teren); s.receiveShadow = true; s.userData.kawalki = kawalki; grupa.add(L.kawalkami(s, kawalki));
    return grupa;
  }

  /* drzewa z miejsca, gdzie stoi miasto, znikają (rozmiar zero) i wracają z nim */
  L.chowajDrzewa = (s, l) => { const w = l.flatMap((t, i) => { if (!t.miasto) return []; const M = new THREE.Matrix4(); s.getMatrixAt(i, M); return [[i, M]]; }), ZERO = new THREE.Matrix4().makeScale(0, 0, 0); if (w.length) T.miasto.drzewa(tak => { for (const [i, M] of w) s.setMatrixAt(i, T.miasto.widac(l[i], tak) ? M : ZERO); s.instanceMatrix.needsUpdate = true; }); };

  function zbudujDrzewa() {
    const pien = kolorSiatki(new THREE.CylinderGeometry(.02, .03, .25, 5, 1, true).translate(0, .1, 0), 0x5d4a36);
    const dol = kolorSiatki(new THREE.ConeGeometry(.19, .6, 6, 1, true).translate(0, .45, 0), 0x36552f), czub = kolorSiatki(new THREE.ConeGeometry(.13, .45, 6, 1, true).translate(0, .775, 0), 0x426538);
    const g = THREE.mergeGeometries([pien, dol, czub]), grupa = new THREE.Group(); grupa.name = 'drzewa';
    /* podział na kwadraty 3 km, żeby karta graficzna pomijała niewidoczne */
    const pola = new Map(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), os = new THREE.Vector3(0, 1, 0);
    for (const t of T.drzewa) { const k = Math.floor(t.x / 3000) + ',' + Math.floor(t.z / 3000); pola.has(k) ? pola.get(k).push(t) : pola.set(k, [t]); }
    for (const l of pola.values()) {
      const s = new THREE.InstancedMesh(g, m.drzewa, l.length);
      l.forEach((t, i) => s.setMatrixAt(i, M.compose(new THREE.Vector3(t.x, t.y - .3, t.z), q.setFromAxisAngle(os, t.o * 6.28), new THREE.Vector3(t.w, t.w, t.w))));
      s.computeBoundingSphere(); s.castShadow = true; grupa.add(s);
      L.chowajDrzewa(s, l);
    }
    return grupa;
  }

  function zbudujChmury() {
    const s = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), m.chmury, 240), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 240; i++) {
      const g = Math.floor(i / 6), r = k => T.los(g, k) - .5, o = k => T.los(i, k) - .5, sk = 130 + 170 * T.los(i, 9);
      M.compose(new THREE.Vector3(r(5) * 34000 + o(6) * 620, 1900 + r(7) * 500 + o(5) * 90, r(8) * 34000 + o(7) * 420), q, new THREE.Vector3(sk * 1.15, sk * (.4 + .35 * T.los(i, 4)), sk));
      s.setMatrixAt(i, M);
    }
    s.name = 'chmury'; s.computeBoundingSphere(); return s;
  }

  function zbudujLotnisko() {
    const grupa = new THREE.Group(); grupa.name = 'lotnisko';
    const plyta = (x, z, s, d, y = 0) => new THREE.PlaneGeometry(s, d).rotateX(-Math.PI / 2).translate(x, y, z);
    const dodaj = (nazwa, listy, material, cien = false, kol = 0) => { const s = new THREE.Mesh(THREE.mergeGeometries(listy), material); s.name = nazwa; s.receiveShadow = true; s.castShadow = cien; s.renderOrder = kol; grupa.add(s); return s; };
    const { dl, szer } = T.PAS;

    dodaj('plyta postojowa', [plyta(247, 0, 156, 680)], m.beton, false, 1);
    dodaj('pas i drogi kolowania', [plyta(0, 0, szer + 8, dl + 120), plyta(160, 0, 24, 2624), plyta(86, 1300, 124, 24), plyta(86, -1300, 124, 24)], m.asfalt, false, 2);

    const f = [];
    for (const x of [-szer / 2 + 1, szer / 2 - 1]) f.push(plyta(x, 0, .9, dl));
    for (let z = -dl / 2 + 150; z < dl / 2 - 150; z += 50) f.push(plyta(0, z + 15, .9, 30));
    /* cyfry z prostych kresek: 36 od południa, 18 od północy */
    const kreski = { 1: 'bc', 3: 'abgcd', 6: 'afgedc', 8: 'abcdefg' }, gdzie = { a: [0, -4, 4, 1], g: [0, 0, 4, 1], d: [0, 4, 4, 1], f: [-1.6, -2, .9, 4.6], b: [1.6, -2, .9, 4.6], e: [-1.6, 2, .9, 4.6], c: [1.6, 2, .9, 4.6] };
    for (const [znak, cyfry] of [[1, '36'], [-1, '18']]) {
      for (let i = -5; i <= 5; i++) if (i) f.push(plyta(i * 3.4, znak * (dl / 2 - 21), 1.8, 30));
      [...cyfry].forEach((c, i) => { for (const k of kreski[c]) { const [x, z, s, d] = gdzie[k]; f.push(plyta(znak * (x + (i ? 3.5 : -3.5)), znak * (dl / 2 - 55 + z * 1.6), s, d * 1.6)); } });
      for (const x of [-7.5, 7.5]) f.push(plyta(x, znak * (dl / 2 - 300), 6, 45));
    }
    f.push(plyta(160, 0, .3, 2600));
    dodaj('oznakowanie', f, m.farba, false, 3);

    const bryla = (x, y, z, s, w, g) => new THREE.BoxGeometry(s, w, g).translate(x, y, z);
    /* hangary i wieża osobno od terminala, bo można je zamienić na gotowe modele */
    const zamienne = [];
    for (const [zestaw, budynki] of [['terminal', T.budynki.filter(b => b.rodzaj === 'terminal')], ['hangary i wieza', T.budynki.filter(b => b.rodzaj !== 'terminal')]]) {
      const sc = [], bl = [], br = [], ok = [], cz = [];
      for (const b of budynki) {
        const front = b.x - b.s / 2;
        if (b.rodzaj === 'hangar') {
          sc.push(bryla(b.x, 5, b.z, b.s, 10, b.g));
          bl.push(new THREE.CylinderGeometry(b.g / 2, b.g / 2, b.s, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, .32, 1).translate(b.x, 10, b.z));
          br.push(bryla(front - .2, 4.5, b.z, .5, 9, b.g * .8));
        } else if (b.rodzaj === 'terminal') {
          sc.push(bryla(b.x, b.w / 2, b.z, b.s, b.w, b.g)); ok.push(bryla(front - .1, 4, b.z, .4, 4, b.g - 8), bryla(front - .1, 10, b.z, .4, 3, b.g - 8)); bl.push(bryla(b.x, b.w + .4, b.z, b.s + 3, .8, b.g + 3));
        } else {
          sc.push(new THREE.CylinderGeometry(3.6, 4.6, 32, 12).translate(b.x, 16, b.z)); ok.push(new THREE.CylinderGeometry(7, 5.4, 5, 12).translate(b.x, 34.5, b.z));
          bl.push(new THREE.CylinderGeometry(7.5, 7.5, 1, 12).translate(b.x, 37.5, b.z)); cz.push(new THREE.CylinderGeometry(.15, .15, 5, 6).translate(b.x, 40, b.z));
        }
      }
      for (const [n, l, mt, cien] of [['sciany', sc, m.sciana, true], ['dachy', bl, m.blacha, true], ['bramy', br, m.brama, false], ['okna', ok, m.okna, true], ['maszt', cz, m.czerwony, true]])
        if (l.length) { const s = dodaj(zestaw + ': ' + n, l, mt, cien); if (zestaw !== 'terminal') zamienne.push(s); }
    }
    grupa.userData.zamienne = zamienne;

    const lampy = (nazwa, punkty, material) => {
      const s = new THREE.InstancedMesh(new THREE.BoxGeometry(.4, .4, .4), material, punkty.length), M = new THREE.Matrix4();
      punkty.forEach((p, i) => s.setMatrixAt(i, M.makeTranslation(p[0], .3, p[1]))); s.name = nazwa; s.computeBoundingSphere(); grupa.add(s);
    };
    const b = [], z = [], c = [];
    for (let k = -dl / 2; k <= dl / 2; k += 50) b.push([-szer / 2 - 2, k], [szer / 2 + 2, k]);
    for (let x = -szer / 2; x <= szer / 2; x += 5) { z.push([x, dl / 2 + 3]); c.push([x, -dl / 2 - 3]); }
    for (let k = 1; k <= 8; k++) for (const x of [-3, 0, 3]) b.push([x, dl / 2 + 40 + k * 45]);
    lampy('lampy pasa', b, m.lampaBiala); lampy('lampy progu', z, m.lampaZielona); lampy('lampy konca', c, m.lampaCzerwona);
    return grupa;
  }

  function zbudujNiebo(kierunek) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: { gora: { value: new THREE.Color(0x3f7fc0) }, dol: { value: L.kolorHoryzontu }, slonce: { value: kierunek } },
      vertexShader: 'varying vec3 k; void main(){ k=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 gora,dol,slonce; varying vec3 k; void main(){ vec3 d=normalize(k); vec3 c=mix(dol,gora,pow(max(d.y,0.),.55)); c=mix(c,FILM?vec3(5.,4.6,3.8):vec3(1.,.97,.88),smoothstep(.99955,.9998,dot(d,slonce))); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n#include <film>\n}',
    }));
    s.name = 'niebo'; s.renderOrder = -10; s.frustumCulled = false; return s;
  }

  L.kolorHoryzontu = new THREE.Color(0xb7cfe0);
  L.zbudujSwiat = function (scena) {
    scena.fog = new THREE.Fog(L.kolorHoryzontu, 5000, 30000);
    const kier = new THREE.Vector3(.55, .72, .42).normalize();
    const slonce = new THREE.DirectionalLight(0xfff4e2, 3.1); slonce.name = 'slonce';
    slonce.castShadow = true; slonce.shadow.mapSize.set(1024, 1024);
    const sc = slonce.shadow.camera; sc.left = sc.bottom = -60; sc.right = sc.top = 60; sc.near = 1; sc.far = 1600;
    slonce.shadow.normalBias = .15;
    const wypelnienie = new THREE.HemisphereLight(0xc4daf0, 0x6b6f55, 1.25); wypelnienie.name = 'rozproszone swiatlo nieba';
    const niebo = zbudujNiebo(kier), woda = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2), m.woda);
    woda.name = 'woda'; woda.position.y = T.WODA;
    const teren = zbudujTeren(), drzewa = zbudujDrzewa(), chmury = zbudujChmury(), lotnisko = zbudujLotnisko();
    scena.add(niebo, slonce, slonce.target, wypelnienie, woda, teren, drzewa, chmury, lotnisko);
    return { niebo, slonce, wypelnienie, woda, teren, drzewa, chmury, lotnisko, kierunekSlonca: kier };
  };
})();
