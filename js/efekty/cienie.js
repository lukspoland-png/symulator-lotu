/* EFEKT „Miękkie cienie”: ostre przy styku, rozmyte tym bardziej, im dalej od bryły, która je rzuca.
   Zwykły cień Three.js jest na ten czas wyłączony, a materiały dostają własną funkcję cienia (mcCien).
   Każda mapa cienia zapisuje dwie liczby: czy coś zasłania słońce (R) i na jakiej WYSOKOŚCI (G, razy R). Wysokość zamiast
   zwykłej głębi: skrzydło, asfalt czy dach mają stałą wysokość, więc przy niskim słońcu nie robią się na nich paski.
   Rozmycie bierze się z pomniejszonych kopii mapy (mipmap), dlatego jest gładkie, bez ziarna i bez schodków.
   Mapy: A samolot (co klatkę, ciasno wokół niego), C budynki (raz), T drzewa wokół kamery (tylko gdy kamera się przesunie),
   M miasto (raz na położenie słońca, jak C), K wnętrze kokpitu (tylko w kokpicie). Po wyłączeniu materiały wracają do dawnych shaderów. */
(function () {
  const L = globalThis.LOT, gra = L.gra, { renderer: R, scena, kamera, swiat } = gra, T = L.teren, V3 = THREE.Vector3, M4 = THREE.Matrix4, S = swiat.kierunekSlonca;
  let wl = false;

  /* ---------- mapy ---------- */
  /* rozm = rozmycie na metr drogi promienia, mak = największe rozmycie w metrach */
  const mapy = {
    A: { rozm: .028, mak: 7, szer: 1024, wys: 1024 }, C: { rozm: .014, mak: 9, szer: 2048, wys: 512 },
    T: { rozm: .016, mak: 4, szer: 2048, wys: 512 }, M: { rozm: .011, mak: 16, szer: 4096, wys: 1024 }, K: { rozm: .03, mak: .16, szer: 512, wys: 512 },
  };
  const PUSTA = new THREE.DataTexture(new Uint8Array(4), 1, 1); PUSTA.needsUpdate = true;
  /* wartości wspólne dla wszystkich materiałów; te same obiekty, więc wystarczy zmienić je raz na klatkę */
  const U = { mcWl: { value: 0 }, mcI: { value: 9 }, mcSloneczko: { value: 1 }, mcOdKam: { value: 40 } };
  { const biel = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); biel.needsUpdate = true; U.mcZ = { value: biel }; }
  for (const [n, m] of Object.entries(mapy)) {
    m.kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); m.kam.matrixAutoUpdate = false; m.scena = new THREE.Scene(); m.scena.matrixWorldAutoUpdate = false; m.lista = []; m.M = new M4(); m.wysO = 0; m.gotowa = false;
    U['mc' + n] = { value: PUSTA }; U['mc' + n + 'm'] = { value: new M4() }; U['mc' + n + 'p'] = { value: new THREE.Vector4() }; U['mc' + n + 'q'] = { value: new THREE.Vector4() };   /* q: siła, poziom szukania, mak, margines brzegu */
  }
  function cel(m, w, h) {
    if (m.cel && m.cel.width === w && m.cel.height === h) return; m.cel?.dispose();
    m.cel = new THREE.WebGLRenderTarget(w, h, { format: THREE.RGFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
  }
  const wspolnaWys = { value: 0 };
  const rzucajacy = mapa => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { wO: wspolnaWys, obraz: { value: mapa || null }, prog: { value: .4 } }, defines: mapa ? { LISTKI: 1 } : {},
    vertexShader: '#ifdef CZESCI\nuniform mat4 cz[CZESCI]; attribute float czesc;\n#endif\nuniform float wO; varying float h; varying vec2 u; void main(){ vec4 q=vec4(position,1.);\n#ifdef USE_INSTANCING\n q=instanceMatrix*q;\n#endif\n#ifdef CZESCI\n q=cz[int(czesc+.5)]*q;\n#else\n q=modelMatrix*q;\n#endif\n h=q.y-wO; u=uv; gl_Position=projectionMatrix*viewMatrix*q; }',
    fragmentShader: 'uniform sampler2D obraz; uniform float prog; varying float h; varying vec2 u; void main(){\n#ifdef LISTKI\n if(texture2D(obraz,u).a<prog) discard;\n#endif\n gl_FragColor=vec4(1.,h,0.,1.); }',
  });
  const zwykly = rzucajacy();

  /* prostokąt widziany od strony słońca: środek c, pół szerokości a, pół wysokości b, zapas głębokości g */
  const ox = new V3(), oy = new V3(), oz = new V3(), GORA = new V3(0, 1, 0), pom = new V3(), pom2 = new V3();
  function osie() { oz.copy(S); ox.crossVectors(GORA, oz).normalize(); oy.crossVectors(oz, ox); }
  function ustawKamere(m, c, a, b, g) {
    const k = m.kam; k.left = -a; k.right = a; k.top = b; k.bottom = -b; k.near = 0; k.far = 2 * g; k.updateProjectionMatrix();
    k.matrixWorld.makeBasis(ox, oy, oz).setPosition(pom.copy(c).addScaledVector(oz, g)); k.matrix.copy(k.matrixWorld); k.matrixWorldInverse.copy(k.matrixWorld).invert(); k.matrixWorldAutoUpdate = false;
    /* świat -> (u, v, wysokość względem wysO) */
    const e = m.M.makeScale(.5, .5, 1).setPosition(.5, .5, 0).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse).elements;
    e[2] = 0; e[6] = 1; e[10] = 0; e[14] = -m.wysO; m.a = a; m.b = b; m.texel = 2 * a / m.cel.width;
  }
  function rysuj(m) {
    for (const p of m.lista) { p.k.matrixWorld.copy(p.o.matrixWorld); if (p.k.isInstancedMesh) { p.k.count = p.o.count; p.k.visible = p.o.count > 0; } if (p.widac) p.k.visible = p.widac(); }
    wspolnaWys.value = m.wysO; R.setRenderTarget(m.cel); R.clear(); R.render(m.scena, m.kam); m.gotowa = true;
  }
  /* wysokość środka promienia i podniesienie słońca -> wartości dla shadera; mnożenie w JS, bo tam liczby są dokładniejsze */
  let naMiescie = false;
  function wyslij(n, sila = 1, szukaj = 5, m = mapy[n]) {
    U['mc' + n].value = m.cel ? m.cel.texture : PUSTA; U['mc' + n + 'm'].value.multiplyMatrices(m.M, kamera.matrixWorld);
    U['mc' + n + 'p'].value.set(.5 / m.a, .5 / m.b, m.texel, m.rozm / S.y); U['mc' + n + 'q'].value.set(m.gotowa ? sila : 0, szukaj, m.mak, n === 'T' ? .10 : .004);
  }

  /* ---------- kto rzuca cień ---------- */
  const dodaj = (m, o, g, mat = zwykly, widac = null) => {
    const k = o.isInstancedMesh ? new THREE.InstancedMesh(g, mat, 1) : new THREE.Mesh(g, mat); if (o.isInstancedMesh) { k.instanceMatrix = o.instanceMatrix; k.boundingSphere = o.boundingSphere; }
    k.frustumCulled = o.isInstancedMesh ? o.frustumCulled : true; k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; m.scena.add(k); m.lista.push({ o, k, widac });
  };
  const wyczysc = m => { m.scena.clear(); m.lista.length = 0; m.gotowa = false; };
  /* prostsza bryła tylko do cienia: wierzchołki zebrane w kratkę, zdegenerowane trójkąty wyrzucone */
  function uprosc(siatki, krok) {
    const poz = [], ind = [], klucze = new Map();
    for (const o of siatki) {
      const ge = o.userData.pelna || o.geometry, p = ge.attributes.position, i = ge.index, n = i ? i.count : p.count, nr = new Int32Array(p.count).fill(-1);
      const daj = k => { if (nr[k] >= 0) return nr[k]; const x = p.getX(k), y = p.getY(k), z = p.getZ(k), kl = Math.round(x / krok) + '_' + Math.round(y / krok) + '_' + Math.round(z / krok); let q = klucze.get(kl); if (q === undefined) { q = poz.length / 3; poz.push(x, y, z); klucze.set(kl, q); } return nr[k] = q; };
      for (let k = 0; k < n; k += 3) { const a = daj(i ? i.getX(k) : k), b = daj(i ? i.getX(k + 1) : k + 1), c = daj(i ? i.getX(k + 2) : k + 2); if (a !== b && b !== c && a !== c) ind.push(a, b, c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(poz.length / 3 * 2), 2)); g.setIndex(ind); g.computeBoundingSphere(); return g;
  }
  const nieprzezroczysty = o => o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial;
  let wersja = '', czesciJeta = null;
  function zbierz() {
    const model = L.znajdz('odrzutowiec: model'), lot = L.znajdz('lotnisko: modele'), las = L.znajdz('drzewa: modele'), k3 = L.kokpit3d?.grupa, jest = !!gra.samolot.gotowy;
    const v = [!!model, jest, !!k3, S.y].join(); if (v === wersja) return; wersja = v; for (const m of Object.values(mapy)) wyczysc(m); osie();
    /* samolot: części nieruchome względem siebie razem, więc kilka wywołań zamiast kilkudziesięciu */
    if (model && jest) {
      if (!czesciJeta) { const gr = new Map(); model.traverse(o => { if (nieprzezroczysty(o)) gr.has(o.parent) ? gr.get(o.parent).push(o) : gr.set(o.parent, [o]); }); czesciJeta = [...gr.values()].map(l => { const sk = l[0].getWorldScale(new V3()).x; let ile = 0; for (const o of l) ile += (o.userData.pelna || o.geometry).attributes.position.count; return { o: l[0], g: uprosc(l, (ile > 20000 ? .03 : .012) / sk) }; }); }
      for (const m of [mapy.A, mapy.K]) { const k = L.razem(czesciJeta, zwykly, false); k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; m.scena.add(k); m.lista.push({ o: model, k, widac: null }); }
    } else gra.samolot.bryly.traverse(o => { if (nieprzezroczysty(o) || o.isMesh && (o.name === 'kadlub')) dodaj(mapy.A, o, o.geometry, zwykly, () => o.visible && o.parent.visible); });
    if (k3) k3.traverse(o => { if (o.isMesh && o.material.isMeshLambertMaterial) dodaj(mapy.K, o, o.geometry); });
    const budynki = []; if (lot && jest) lot.traverse(o => { if (o.isMesh) budynki.push(o); }); swiat.lotnisko.traverse(o => { if (o.isMesh && o.castShadow && !(jest && swiat.lotnisko.userData.zamienne.includes(o))) budynki.push(o); });
    for (const o of budynki) dodaj(mapy.C, o, o.userData.pelna || o.geometry);
    if (L.miasto) { const o = L.miasto.budynki; dodaj(mapy.M, o, o.geometry); L.kawalkami(mapy.M.lista[0].k, o.userData.kawalki, k => !k.poziom); }
    if (las && jest) las.children.forEach(o => { if (o.castShadow) dodaj(mapy.T, o, o.geometry, matDrzew || (matDrzew = rzucajacy(o.material.map))); }); else for (const o of swiat.drzewa.children) dodaj(mapy.T, o, o.geometry);
  }
  let matDrzew = null;

  /* budynki: prostokąt dopasowany do nich od strony słońca, liczony raz na położenie słońca i zestaw modeli */
  function mapaBudynkow(m) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; const b = new THREE.Box3();
    for (const { o } of m.lista) { o.updateWorldMatrix(true, false); if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); b.min.y = Math.max(b.min.y, -1); for (let i = 0; i < 8; i++) { pom.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z); const x = pom.dot(ox), y = pom.dot(oy), z = pom.dot(oz); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } }
    const ZAP = 14, a = (x1 - x0) / 2 + ZAP, w = m.szer, tx = 2 * a / w; let h = 128; while (h * tx / 2 < (y1 - y0) / 2 + ZAP) h += 128; cel(m, w, h); m.wysO = 0;
    ustawKamere(m, pom2.set(0, 0, 0).addScaledVector(ox, (x0 + x1) / 2).addScaledVector(oy, (y0 + y1) / 2).addScaledVector(oz, (z0 + z1) / 2), a, h * tx / 2, (z1 - z0) / 2 + 20); rysuj(m);
  }
  /* cień miasta na jego ulicach nie zmienia się, dopóki stoi słońce, więc jest gotowym obrazem widzianym z góry: jeden odczyt zamiast kilkunastu */
  let cienUlic = null;
  function ulice() {
    const m = mapy.M, B = T.miasto; if (!cienUlic) {
      cienUlic = new THREE.WebGLRenderTarget(2048, 2048, { format: THREE.RedFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const k = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, mapa: { value: null }, naM: { value: m.M }, mp: { value: new THREE.Vector4() }, mq: { value: new THREE.Vector4() } }, vertexShader: 'varying vec2 w; void main(){ w=position.xy; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 w; uniform sampler2D mapa; uniform mat4 naM; uniform vec4 mp,mq;${FUNKCJA}void main(){ gl_FragColor=vec4(mcMapa(mapa,(naM*vec4(w.x*${B.POL}.+${B.SX.toFixed(1)},0.,w.y*${B.POL}.+${B.SZ.toFixed(1)},1.)).xyz,mp,mq,.5)); }` })); k.frustumCulled = false; const s = new THREE.Scene(); s.add(k); cienUlic.scena = s; cienUlic.u = k.material.uniforms;
    }
    cienUlic.u.mapa.value = m.cel.texture; cienUlic.u.mp.value.set(.5 / m.a, .5 / m.b, m.texel, m.rozm / S.y); cienUlic.u.mq.value.set(1, 4, m.mak, .004); R.setRenderTarget(cienUlic); R.render(cienUlic.scena, m.kam); U.mcZ.value = cienUlic.texture;
  }
  /* drzewa: obszar przed kamerą; środek skacze po kratce 32 punktów mapy, więc krawędzie cieni stoją w miejscu */
  const POLT = 200, srT = new V3(1e9, 0, 0), srodek = new V3(), wzrok = new V3(); let listaT = -1;
  function mapaDrzew() {
    const m = mapy.T, tx = 2 * POLT / m.szer, w = Math.min(2048, Math.ceil((2 * POLT * S.y + 34) / tx / 128) * 128); cel(m, m.szer, w);
    kamera.getWorldDirection(wzrok); wzrok.y = 0; if (wzrok.lengthSq() > 1e-4) wzrok.normalize(); srodek.copy(kamera.position).addScaledVector(wzrok, POLT * .62); srodek.y = T.wysokosc(srodek.x, srodek.z) + 8;
    const kr = 32 * tx, x = Math.round(srodek.dot(ox) / kr) * kr, y = Math.round(srodek.dot(oy) / kr) * kr, z = srodek.dot(oz), daleko = Math.abs(x - srT.x) > kr * 1.5 || Math.abs(y - srT.y) > kr * 1.5 || Math.abs(z - srT.z) > 120;
    let ile = 0; for (const p of m.lista) ile += p.o.count; if (m.gotowa && !daleko && ile === listaT) return; listaT = ile; if (daleko || !m.gotowa) { srT.set(x, y, z); m.wysO = Math.round(srodek.y); }
    ustawKamere(m, pom2.set(0, 0, 0).addScaledVector(ox, srT.x).addScaledVector(oy, srT.y).addScaledVector(oz, srT.z), POLT, w * tx / 2, 420); rysuj(m);
  }

  /* ---------- shader ---------- */
  const DYSK = [[0, 0], [.95, .12], [.58, .76], [-.13, .95], [-.77, .57], [-.95, -.13], [-.57, -.77], [.14, -.95], [.77, -.57]];
  const PROBKI = 9;
  /* margines wysokości (m): o tyle wyżej musi być bryła, żeby rzucić cień na daną klasę; własna mapa klasy dostaje zapas, obca prawie żaden */
  const KLASY = { ziemia: { A: .004, C: .03, T: .06 }, budynek: { A: .01, C: .22 }, miasto: { A: .01, M: 1.7 }, ulica: { A: .004 }, miejskie: { C: .1 }, samolot: { A: .035, C: .05, T: .1 }, drzewo: { A: .02, C: .1, T: 1.6 }, kokpit: { K: .006, C: .05 } };
  const ODSUN = { budynek: ['C', .22], miasto: ['M', .9], samolot: ['A', .022], kokpit: ['K', .008] };   /* odsunięcie punktu od ściany, z której patrzymy */
  const FUNKCJA = `
uniform float mcWl,mcSloneczko,mcOdKam; uniform int mcI;
const vec2 mcD[${PROBKI}]=vec2[${PROBKI}](${DYSK.slice(0, PROBKI).map(d => `vec2(${d[0].toFixed(2)},${d[1].toFixed(2)})`).join()});
/* p: u i v na metr, punkt mapy w metrach, rozmycie na metr wysokości; q: siła, poziom szukania, największe rozmycie, brzeg */
float mcMapa(sampler2D t,vec3 v,vec4 p,vec4 q,float zapas){
 vec2 br=min(v.xy,1.-v.xy); float sila=q.x*smoothstep(0.,q.w,min(br.x,br.y)); if(sila<=0.) return 1.;
 vec2 b=textureLod(t,v.xy,q.y).rg; if(b.r<.003) return 1.;
 float najm=p.z*1.6, w=clamp((b.g/b.r-v.z)*p.w,najm,q.z);
 b=textureLod(t,v.xy,log2(w/p.z)+.6).rg; if(b.r<.0015) return 1.; w=clamp((b.g/b.r-v.z)*p.w,najm,q.z);
 /* bardzo wysoko lecący samolot: cień na ziemi powoli blednie, a cień na nim samym zostaje */
 sila*=1.-smoothstep(30.,250.,b.g/max(b.r,.0005)-v.z)*step(q.z,10.);   /* w mieście wieże rzucają cień z każdej wysokości */
 /* środek cienia: wszystko dookoła zasłonięte i wyraźnie wyżej, więc krawędzi tu nie ma i nie trzeba jej rozmywać */
 if(b.r>.997&&b.g/b.r-v.z>zapas*8.+.12) return 1.-sila;
 float l=max(0.,log2(w/p.z)-1.35),s=0.; vec2 k=p.xy*w*.62;
 for(int i=0;i<mcI;i++){ vec2 c=textureLod(t,v.xy+mcD[i]*k,l).rg; s+=c.r*smoothstep(zapas,zapas*2.2+.004,c.g/max(c.r,.0005)-v.z); }
 return 1.-sila*min(1.,s/${PROBKI}.);
}
`;
  function kodKlasy(kl) {
    const K = KLASY[kl], od = ODSUN[kl]; let u = kl === 'ulica' ? 'uniform sampler2D mcZ;\n' : '', f = `float mcCien(vec3 p,vec3 n){ float s=${kl === 'samolot' || kl === 'kokpit' ? 'mcSloneczko' : 'mix(mcSloneczko,1.,smoothstep(mcOdKam,mcOdKam*3.5,length(p)))'};`;
    for (const [m, z] of Object.entries(K)) { u += `uniform sampler2D mc${m}; uniform mat4 mc${m}m; uniform vec4 mc${m}p,mc${m}q;\n`; f += ` if(mc${m}q.x>0.) s*=mcMapa(mc${m},(mc${m}m*vec4(p${od && od[0] === m ? `+n*${od[1].toFixed(3)}` : ''},1.)).xyz,mc${m}p,mc${m}q,${z.toFixed(4)});`; }
    /* ściany miasta: pięć próbek zamiast dziewięciu, a dalej niż 700 m dwie */
    return u + (kl === 'miasto' ? FUNKCJA.replace('i<mcI', 'i<ile').replace('float l=max(', 'int ile=vViewPosition.z>700.?2:5; float l=max(').replace('mcD[i]', 'mcD[ile==2?i*4+1:i*2]').replace(`/${PROBKI}.`, '/float(ile)') : FUNKCJA) + f + ' return s; }\n';
  }
  /* ściana miasta odwrócona od słońca i tak nie dostaje światła, więc jej cienia nie liczymy */
  /* w shaderze są oba cienie, miękki i dawny; który działa, decyduje mcWl */
  const oplecione = new Map();
  function oplec(mat, kl) {
    if (!mat || oplecione.has(mat) || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial) || mat === L.materialy.chmury) return; oplecione.set(mat, kl);
    const przed = mat.onBeforeCompile, klucz = mat.customProgramCacheKey.bind(mat)(), kod = kodKlasy(kl);
    mat.onBeforeCompile = function (s, r) {
      przed.call(mat, s, r); Object.assign(s.uniforms, U);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + kod).replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n if(mcWl>.5' + (kl === 'miasto' ? '&&dot(nonPerturbedNormal,directLight.direction)>0.' : '') + ') directLight.color *= mcCien( -vViewPosition, nonPerturbedNormal )' + (kl === 'ulica' ? '*texture2D(mcZ,miP/2500.+.5).r' : '') + ';').replaceAll('color*=receiveShadow?', 'color*=(receiveShadow&&mcWl<.5)?').replaceAll('directLight.visible && receiveShadow', 'directLight.visible && receiveShadow && mcWl<.5'));
    };
    mat.customProgramCacheKey = () => klucz + '|miekkie-' + kl; mat.needsUpdate = true;
  }
  const ZIEMIA = new Set(['teren', 'woda', 'beton', 'asfalt', 'farba'].map(n => L.materialy[n]));
  function oplecWszystko() {
    for (const [stary, x] of L.powierzchnie?.nowe || []) oplec(x, ZIEMIA.has(stary) ? 'ziemia' : 'budynek');
    const galaz = (o, kl) => o?.traverse(x => { if (x.isMesh) oplec(x.material, kl); });
    galaz(L.kokpit3d?.grupa, 'kokpit'); galaz(gra.samolot.obiekt, 'samolot'); galaz(L.znajdz('lotnisko: modele'), 'budynek'); galaz(swiat.drzewa, 'drzewo');
    L.znajdz('drzewa: modele')?.children.forEach(o => { if (o.castShadow) oplec(o.material, 'drzewo'); });
    L.znajdz('drzewa: modele')?.children.forEach(o => { if (o.material.name === 'drzewa: miejskie') oplec(o.material, 'miejskie'); });
    if (L.miasto) for (const o of L.miasto.grupa.children) oplec(o.material, o.name.startsWith('miasto: budynki') ? 'miasto' : 'ulica');
    swiat.lotnisko.traverse(o => { if (o.isMesh) oplec(o.material, ZIEMIA.has(o.material) || [...ZIEMIA].some(z => L.powierzchnie && L.powierzchnie.nowe.get(z) === o.material) ? 'ziemia' : 'budynek'); });
    scena.traverse(o => { if (o.isMesh) oplec(o.material, 'ziemia'); });
  }

  /* ---------- co klatkę ---------- */
  let licznik = 0, polA = 0;
  function klatka(g) {
    if (licznik++ % 20 === 0) oplecWszystko(); zbierz(); kamera.updateMatrixWorld(); osie(); const s = g.stan, ob = g.samolot.obiekt; ob.updateMatrixWorld(true);
    const stCel = R.getRenderTarget(), stAuto = R.autoClear, stKol = R.getClearColor(new THREE.Color()), stAlfa = R.getClearAlpha(); R.autoClear = false; R.setClearColor(0, 0);
    if (!mapy.C.gotowa && mapy.C.lista.length) mapaBudynkow(mapy.C); if (T.miasto.wl && !mapy.M.gotowa && mapy.M.lista.length && L.miasto.grupa.visible) { mapaBudynkow(mapy.M); ulice(); }
    mapaDrzew();
    /* samolot: im wyżej leci, tym większy zapas na rozmyty cień; blednięcie cienia na ziemi liczy shader */
    const nad = Math.max(0, s.p.y - Math.max(T.WODA, T.wysokosc(s.p.x, s.p.z))), silaA = s.rozbity ? 0 : 1, wKok = g.kokpit && !s.rozbity && !!g.samolot.kokpit3d; let alt = 0;
    if (!s.rozbity) {
      const m = mapy.A; cel(m, m.szer, m.wys); if (!polA || nad > 9 && polA < 14 || nad < 6 && polA > 14) polA = nad > 7 ? 19 : 11.6; m.wysO = s.p.y; /* w kokpicie mapy samolotu i wnętrza powstają na zmianę, co drugą klatkę; przesunięcie samolotu jest zawsze bieżące */
      ustawKamere(m, s.p, polA, polA, 14); if (!wKok || licznik & 1 || !m.gotowa) rysuj(m);
      alt = Math.min(m.mak, Math.max(.5, (nad + 3) * m.rozm / S.y));
    }
    if (wKok) { const m = mapy.K; cel(m, m.szer, m.wys); pom2.set(0, -.35, .1).add(g.samolot.oko).applyQuaternion(s.q).add(s.p); m.wysO = pom2.y; ustawKamere(m, pom2.clone(), 1.25, 1.25, 9); if (!(licznik & 1) || !m.gotowa) rysuj(m); } else mapy.K.gotowa = false;
    R.setRenderTarget(stCel); R.autoClear = stAuto; R.setClearColor(stKol, stAlfa);
    /* samolot i najbliższa ziemia w cieniu chmury; dalej robi to zasłona powietrza, która zaczyna się właśnie od tej odległości */
    U.mcSloneczko.value = L.chmury?.slonceW ? .12 + .88 * L.chmury.slonceW(s.p.x, s.p.y, s.p.z) : 1; U.mcOdKam.value = g.kokpit ? 12 : 40;
    wyslij('A', silaA, Math.max(4.5, Math.log2(alt / mapy.A.texel) + .8)); 
    /* Miejsce na mapę budynków jest w shaderach jedno, a lotnisko i miasto dzieli 3,5 km. Nad miastem teren, drzewa i samolot dostają w nim mapę miasta,
       przy lotnisku mapę lotniska, a pomiędzy (1,1-2,3 km od środka pasa) jedna blednie, zanim pojawi się druga. Samo miasto ma swoją mapę zawsze. */
    const zM = T.miasto.wl && mapy.M.gotowa ? kamera.position.z : 1e4; naMiescie = zM < -1700; if (naMiescie) wyslij('C', T.gladko(1700, 2300, -zM), 4.5, mapy.M); else wyslij('C', mapy.C.gotowa ? 1 - T.gladko(1100, 1700, -zM) : 0, 4.5); wyslij('M', zM < 1e4 ? 1 : 0, 4); wyslij('T', 1, 2.5); wyslij('K', wKok ? 1 : 0, 4);
  }

  function przelacz(tak) {
    wl = tak; U.mcWl.value = tak ? 1 : 0; oplecWszystko(); R.shadowMap.autoUpdate = !tak;   /* mapa dawnych cieni czeka, nie licząc się */
    if (!tak) for (const n of Object.keys(mapy)) U['mc' + n + 'q'].value.x = 0;
  }
  /* czy cień z którejś mapy może paść na ten kawałek terenu (prostopadłościan min-max) */
  function siega(k) {
    const cx = (k.min.x + k.max.x) / 2, cy = (k.min.y + k.max.y) / 2, cz = (k.min.z + k.max.z) / 2, dx = k.max.x - cx, dy = k.max.y - cy, dz = k.max.z - cz;
    for (const n of ['A', 'C', 'T']) {
      if (n === 'C' && naMiescie) { const a = T.miasto, d = 300 / S.y; if (U.mcCq.value.x > 0 && k.max.x > a.SX - 1200 - Math.max(0, S.x * d) && k.min.x < a.SX + 1200 - Math.min(0, S.x * d) && k.max.z > a.SZ - 1000 && k.min.z < a.SZ + 1450) return true; continue; }
      if (!(U['mc' + n + 'q'].value.x > 0) || n === 'A' && mapy.A.wysO - 20 - k.max.y > 250) continue; const e = mapy[n].M.elements;
      if (Math.abs(e[0] * cx + e[4] * cy + e[8] * cz + e[12] - .5) < .5 + Math.abs(e[0]) * dx + Math.abs(e[4]) * dy + Math.abs(e[8]) * dz && Math.abs(e[1] * cx + e[5] * cy + e[9] * cz + e[13] - .5) < .5 + Math.abs(e[1]) * dx + Math.abs(e[5]) * dy + Math.abs(e[9]) * dz) return true;
    }
    return false;
  }
  L.cienie = { siega, mapy, U, oplecWszystko, oplecione, zbierz, get wl() { return wl; } };
  L.efekty.dodaj('cienie', { wlacz() { przelacz(true); }, wylacz() { przelacz(false); }, klatka });
})();
