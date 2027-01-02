/* EFEKT „Modele 3D”: gotowe modele zamiast prostych brył. Autorzy i licencje: modele/AUTORZY-MODELI.txt
   Pliki modele/*.js to modele GLB zapisane jako tekst, dzięki temu działają z dwukliku, bez serwera. */
(function () {
  const L = globalThis.LOT; if (!L.gra) return;   /* bez WebGL o wszystkim mówi już menu */
  const m = L.materialy, T = L.teren, V3 = THREE.Vector3;
  const napis = document.getElementById('ladowanie-modeli'), guziki = ['b-pas', 'b-ladowanie', 'b-miasto'].map(i => document.getElementById(i));

  /* numer w adresie pochodzi z zawartości pliku: niezmieniony model nie pobiera się od nowa */
  const skrypt = nazwa => new Promise((ok, zle) => { const v = globalThis.LOT_WERSJE?.[nazwa], src = 'modele/' + nazwa + '.js' + (v ? '?v=' + v : ''), s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => zle(new Error('Brak pliku ' + src)); document.head.append(s); });
  async function wczytaj(nazwa) {
    await skrypt(nazwa);
    const t = atob(globalThis.LOT_MODELE[nazwa]); delete globalThis.LOT_MODELE[nazwa];
    const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i);
    const g = await new THREE.GLTFLoader().parseAsync(b.buffer, ''), s = g.scene; s.animations = g.animations; s.updateMatrixWorld(true); return s;
  }
  /* lżejsze wersje siatek z pliku modele/uproszczone.js; pełna zostaje w userData.pelna i dalej rzuca cień */
  const numery = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Uint16Array(u.buffer); };
  function wybierz(pelna, ind) {
    const nr = new Map(), nowe = new Uint16Array(ind.length); ind.forEach((v, i) => { if (!nr.has(v)) nr.set(v, nr.size); nowe[i] = nr.get(v); });
    const g = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(pelna.attributes)) { const t = new Float32Array(nr.size * a.itemSize); for (const [v, k] of nr) for (let j = 0; j < a.itemSize; j++) t[k * a.itemSize + j] = a.array[v * a.itemSize + j]; g.setAttribute(n, new THREE.BufferAttribute(t, a.itemSize)); }
    return g.setIndex(new THREE.BufferAttribute(nowe, 1));
  }
  function odchudz(korzen, spis) {
    const l = siatki(korzen).filter(o => o.material.isMeshStandardMaterial); if (l.length !== spis?.length || l.some((o, i) => o.geometry.attributes.position.count !== spis[i][0])) { console.warn('uproszczone.js nie pasuje do modelu, zostaje pełny'); return []; }
    l.forEach((o, i) => { const p = o.geometry; o.userData.pelna = p; o.userData.zew = o.geometry = wybierz(p, numery(spis[i][1])); if (spis[i][2] != null) o.userData.kok = wybierz(p, numery(spis[i][2])); }); return l;
  }
  const siatki = s => { const l = []; s.traverse(o => { if (o.isMesh) l.push(o); }); return l; };
  /* skleja siatki o tym samym materiale; M = dodatkowe przekształcenie do układu gry */
  function sklej(lista, M) {
    const wg = new Map(), grupa = new THREE.Group();
    for (const o of lista) {
      const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, o.geometry.attributes[a].clone());
      if (o.geometry.index) g.setIndex(o.geometry.index.clone());
      const W = M.clone().multiply(o.matrixWorld); g.applyMatrix4(W);
      if (W.determinant() < 0 && g.index) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } }
      wg.has(o.material) ? wg.get(o.material).push(g) : wg.set(o.material, [g]);
    }
    for (const [mt, gg] of wg) { const s = new THREE.Mesh(THREE.mergeGeometries(gg), mt); s.castShadow = !mt.transparent; s.receiveShadow = true; grupa.add(s); }
    return grupa;
  }

  /* ---------- odrzutowiec: 18,8 m długości, 13,7 m rozpiętości ---------- */
  function raptor(scena, uproszczone) {
    const SK = 6.8, CHOWANE = .42, WYSUNIETE = 6.67;   /* sekundy animacji: podwozie w kadłubie i wysunięte */
    const w = n => { const o = scena.getObjectByName(n); if (!o) throw new Error('Brak części modelu: ' + n); return o; };
    /* prawa strona samolotu to w modelu ujemne x */
    const stery = { klapaP: 'Empty011_43', klapaL: 'Empty009_39', lotkaP: 'Empty012_45', lotkaL: 'Empty010_41', wysokoscP: 'Cube044_79', wysokoscL: 'Cube043_66', kierunekP: 'Empty007_35', kierunekL: 'Empty008_37' };
    const podwozie = ['Cube055_27', 'Cube059_32', 'Empty003_12', 'Empty004_16', 'Empty005_18', 'Cylinder013_25', 'Cube056_28', 'Cylinder018_31', 'Cube060_33', 'Cube016_68', 'Cube050_69', 'Cube051_70', 'Cube052_71', 'Cube048_91', 'Cube049_92'];
    const animacja = scena.animations[0], mikser = new THREE.AnimationMixer(scena);
    const calosc = mikser.clipAction(animacja); calosc.play(); mikser.setTime(CHOWANE);
    const poza = new Map(); scena.traverse(o => poza.set(o, [o.position.clone(), o.quaternion.clone()]));
    calosc.stop(); mikser.uncacheClip(animacja); poza.forEach(([p, q], o) => { o.position.copy(p); o.quaternion.copy(q); });
    scena.updateMatrixWorld(true);

    /* części nieruchome względem siebie sklejone w jedną, żeby karta graficzna miała mniej pracy */
    const korzen = w('GLTF_SceneRootNode'), ruchome = new Set([...Object.values(stery), ...podwozie].map(w)), grupy = new Map([[korzen, []]]);
    let szklo = null;
    for (const o of siatki(scena)) { let r = o; while (r !== korzen && !ruchome.has(r)) r = r.parent; grupy.has(r) ? grupy.get(r).push(o) : grupy.set(r, [o]); if (o.material.transparent) szklo = o.material; }
    const sklejone = [...grupy].map(([r, l]) => [r, sklej(l, r.matrixWorld.clone().invert())]);
    for (const [r, g] of sklejone) { for (const c of [...r.children]) if (r !== korzen || !ruchome.has(c)) r.remove(c); r.add(g); }

    const klip = new THREE.AnimationClip('podwozie', -1, animacja.tracks.filter(t => podwozie.includes(t.name.split('.')[0]))); mikser.clipAction(klip).play();
    const s0 = {}; for (const [k, n] of Object.entries(stery)) { const o = w(n); s0[k] = { o, q: o.quaternion.clone() }; }
    const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), dq = new THREE.Quaternion(), obroc = (k, os, a) => s0[k].o.quaternion.copy(s0[k].q).multiply(dq.setFromAxisAngle(os, a));

    const gr = new THREE.Group(); gr.name = 'odrzutowiec: model';
    /* koła główne dokładnie tam, gdzie styka się z ziemią samolot w fizyce */
    mikser.setTime(WYSUNIETE); scena.updateMatrixWorld(true);
    const kola = new THREE.Box3().setFromObject(w('Cylinder013_25')), srodek = kola.getCenter(new V3()), przod = new THREE.Box3().setFromObject(w('Empty003_12'));
    scena.scale.setScalar(SK); scena.rotation.y = Math.PI; scena.position.set(0, -kola.min.y * SK, srodek.z * SK);
    /* drobny obrót wokół kół głównych (około 1 stopnia), żeby przednie koło też stało na ziemi, a nie w niej */
    const os = new THREE.Group(); os.position.set(0, -L.dane.kolaY, L.dane.kolaZ); os.add(scena); gr.add(os);
    os.rotation.x = Math.atan2(kola.min.y - przod.min.y, przod.getCenter(new V3()).z - srodek.z); gr.updateMatrixWorld(true);
    const wGrze = (x, y, z) => new V3(x, y, z).applyMatrix4(scena.matrixWorld);

    const plomienie = [-1, 1].map(k => { const p = new THREE.Mesh(new THREE.ConeGeometry(.36, 3.6, 16, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.8), m.plomien); p.position.copy(wGrze(k * .11, .135, -1.02)); gr.add(p); return p; });
    const lekkie = odchudz(gr, uproszczone.jet); let bylKokpit = false;
    const kryciePoza = szklo.opacity; let ostatnie = -1;
    return {
      gr, oko: wGrze(0, .295, .7),
      odswiez() { bylKokpit = null; },
      get zKokpitu() { return !!bylKokpit; },
      widokKokpitu(tak) { if (tak !== bylKokpit) { bylKokpit = tak; for (const o of lekkie) o.geometry = tak ? o.userData.kok : L.ao?.wl && o.userData.zewAO || o.userData.zew; } szklo.visible = !(tak && L.gra.samolot.bezSzyby); szklo.opacity = tak ? (L.gra.samolot.kokpit3d ? .04 : .1) : kryciePoza; },
      klatka(s) {
        if (s.podwozie !== ostatnie) { ostatnie = s.podwozie; mikser.setTime(CHOWANE + (WYSUNIETE - CHOWANE) * s.podwozie); }
        const kl = s.klapy * .3, z = s.ster.z * .35;
        obroc('klapaP', X, -kl); obroc('klapaL', X, -kl); obroc('lotkaP', X, z); obroc('lotkaL', X, -z);
        obroc('wysokoscP', X, s.ster.x * .3); obroc('wysokoscL', X, s.ster.x * .3); obroc('kierunekP', Y, s.ster.y * .35); obroc('kierunekL', Y, s.ster.y * .35);
        const f = Math.max(0, (s.silnik - .75) / .25); for (const p of plomienie) { p.visible = f > .02 && !L.plomien?.wl; p.scale.set(1, .8, .4 + f * (.75 + .15 * Math.random())); }
      },
    };
  }

  /* ---------- lotnisko ---------- */
  function lotnisko(wieza, hangar, uproszczone) {
    const g = new THREE.Group(); g.name = 'lotnisko: modele';
    for (const b of T.budynki) {
      if (b.rodzaj === 'wieza') { const w = sklej(siatki(wieza), new THREE.Matrix4().makeTranslation(b.x, 0, b.z)); odchudz(w, uproszczone.wieza); g.add(w); }
      /* fundament (dolne 2,8 m modelu) jest pod ziemią, wrota w stronę płyty postojowej (zachód) */
      if (b.rodzaj === 'hangar') { const h = g.userData.h || (g.userData.h = sklej(siatki(hangar), new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(.85, -.05, -.09)))); if (!h.userData.lekki) { h.userData.lekki = 1; odchudz(h, uproszczone.hangar); } const k = h.clone(); k.children.forEach((o, i) => { o.userData = h.children[i].userData; }); k.position.set(b.x, 0, b.z); g.add(k); }
    }
    return g;
  }

  /* ---------- drzewa: blisko pełny model, dalej dwa skrzyżowane obrazki ---------- */
  function las(scena, renderer) {
    const GRANICA = 700, ZAPAS = 80, grupa = new THREE.Group(); grupa.name = 'drzewa: modele';
    const wzory = siatki(scena).sort((a, b) => a.name < b.name ? -1 : 1).map(o => {
      const g = sklej([o], new THREE.Matrix4()).children[0].geometry; g.computeBoundingBox(); const bb = g.boundingBox, p = g.attributes.position;
      let sx = 0, sz = 0, n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) < bb.min.y + .3) { sx += p.getX(i); sz += p.getZ(i); n++; }
      const h = bb.max.y - bb.min.y; g.translate(-sx / n, -bb.min.y, -sz / n).scale(1 / h, 1 / h, 1 / h); g.computeBoundingBox();
      /* listki to płaskie kartki: światło liczone jak dla całej korony, inaczej połowa z nich jest czarna */
      const nor = g.attributes.normal, w = new V3(); for (let i = 0; i < p.count; i++) { w.set(p.getX(i), .06, p.getZ(i)).normalize(); nor.setXYZ(i, w.x, w.y, w.z); }
      return g;
    });
    const mat = siatki(scena)[0].material; mat.transparent = false; mat.depthWrite = true; mat.alphaTest = .4;

    /* obrazki do oddali: każde drzewo sfotografowane raz przy starcie */
    const cel = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace });
    const studio = new THREE.Scene(), aparat = new THREE.OrthographicCamera(-.25, .25, 1, 0, -2, 2), foto = new THREE.MeshBasicMaterial({ map: mat.map, alphaTest: .4, side: THREE.DoubleSide });
    const stare = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha(), renderer.autoClear];
    renderer.autoClear = false; renderer.setClearColor(0x2c3520, 0); cel.scissorTest = false; renderer.setRenderTarget(cel); renderer.clear();
    wzory.forEach((g, i) => { cel.viewport.set(i % 4 * 256, (i >> 2) * 512, 256, 512); renderer.setRenderTarget(cel); studio.clear(); studio.add(new THREE.Mesh(g, foto)); renderer.render(studio, aparat); });
    renderer.setRenderTarget(stare[0]); renderer.setClearColor(stare[1], stare[2]); renderer.autoClear = stare[3]; foto.dispose();

    /* pomniejszone kopie obrazków liczone tutaj, a nie przez kartę: przezroczystość = jaka część piksela to drzewo, a kolor jest średnią samych liści,
       bez tła. Zwykłe pomniejszanie mieszało liście z ciemnym tłem. Kopie kończą się na drzewku 8 pikseli, żeby sąsiednie obrazki się nie zlały. */
    const kopie = (() => {
      let w = 1024, a = new Uint8Array(w * w * 4), f = new Float32Array(w * w * 4); renderer.readRenderTargetPixels(cel, 0, 0, w, w, a); cel.dispose();
      const lin = Float32Array.from({ length: 256 }, (_, i) => (i /= 255) <= .04045 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4), nieLin = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055), l = [];
      for (let i = 0; i < f.length; i += 4) if (a[i + 3]) { f[i] = lin[a[i]]; f[i + 1] = lin[a[i + 1]]; f[i + 2] = lin[a[i + 2]]; f[i + 3] = 1; }   /* kolor pomnożony przez krycie */
      const sr = [0, 0, 0, 0]; for (let i = 0; i < f.length; i++) sr[i & 3] += f[i];
      for (;;) {
        const d = new Uint8Array(w * w * 4); for (let i = 0; i < f.length; i += 4) { const k = f[i + 3]; for (let j = 0; j < 3; j++) d[i + j] = nieLin(k > .004 ? f[i + j] / k : sr[j] / sr[3]); d[i + 3] = Math.round(k * 255); }
        l.push({ data: d, width: w, height: w }); if (w === 16) return l;
        const n = w / 2, g = new Float32Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let j = 0; j < 4; j++) { const q = (y * 2 * w + x * 2) * 4 + j; g[(y * n + x) * 4 + j] = (f[q] + f[q + 4] + f[q + w * 4] + f[q + w * 4 + 4]) / 4; } f = g; w = n;
      }
    })();
    const obrazki = new THREE.DataTexture(kopie[0].data, 1024, 1024); obrazki.mipmaps = kopie; obrazki.colorSpace = THREE.SRGBColorSpace; obrazki.magFilter = THREE.LinearFilter; obrazki.minFilter = THREE.LinearMipmapLinearFilter; obrazki.needsUpdate = true;
    /* bez połysku, tak jak w modelu z bliska: połysk pod słońce robił z oświetlonej połowy korony jasny nalot, który zlewał się z ziemią.
       Brzegi wygładza MSAA: krycie piksela decyduje, ile z czterech próbek zajmuje drzewo, więc daleko drzewa roztapiają się, a nie rozpadają. */
    const matDal = new THREE.MeshPhysicalMaterial({ map: obrazki, side: THREE.DoubleSide, roughness: 1, specularIntensity: 0, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    /* ta sama granica w obu materiałach, więc drzewo jest zawsze dokładnie w jednej wersji */
    const granica = (mt, warunek) => { mt.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n if (distance(cameraPosition.xz, instanceMatrix[3].xz) ${warunek} ${GRANICA}.*min(1.,pow(dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz)*${(1 / 143).toFixed(6)},2.))) transformed = vec3(0.);\n#endif`); }; mt.customProgramCacheKey = () => 'las' + warunek; };
    granica(mat, '>='); granica(matDal, '<');
    /* model z bliska: w pomniejszonych kopiach tekstury cienki pień i brzegi listków spadały pod próg przezroczystości i wypadały. Próg rośnie teraz
       razem z pomniejszeniem, a brzeg wygładza MSAA. */
    { const przed = mat.onBeforeCompile; mat.onBeforeCompile = (s, r) => { przed(s, r); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `{ vec2 a=dFdx(vMapUv)*${mat.map.image.width}., b=dFdy(vMapUv)*${mat.map.image.width}.; float k=diffuseColor.a*(1.+.25*max(0.,.5*log2(max(dot(a,a),dot(b,b))))); k=clamp((k-.4)/max(fwidth(k),.0001)+.5,0.,1.); if(k<.03) discard; diffuseColor.a=k; }`); }; }
    Object.assign(mat, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });

    /* wszystkie gatunki mają ten sam krzyż z dwóch obrazków; numer obrazka niesie każde drzewo osobno, więc cały kwadrat lasu to jedno polecenie */
    const granicaDal = matDal.onBeforeCompile; matDal.onBeforeCompile = (s, r) => { granicaDal(s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 kafel;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv += kafel;')
      /* korona jest okrągła: środek obrazka patrzy na nas, a boki na boki */
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalize(transformedNormal) + .8 * normalize((viewMatrix * vec4(cameraPosition.x - instanceMatrix[3].x, 0., cameraPosition.z - instanceMatrix[3].z, 0.)).xyz);');
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if (diffuseColor.a < .03) discard; diffuseColor.a = min(1., diffuseColor.a * 1.1);'); };
    /* drzewa w mieście: te same obrazki, ale prostsze światło, bo jest ich dużo na jednym ekranie; z daleka maleją do zera, zanim przestaną być rysowane */
    const ZNIKA = 3900;
    const matMiasto = new THREE.MeshLambertMaterial({ map: obrazki, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); matMiasto.name = 'drzewa: miejskie'; const dalekie = matDal.onBeforeCompile; matMiasto.onBeforeCompile = (s, r) => { dalekie(s, r); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed *= 1.-smoothstep(${ZNIKA - 900}.,${ZNIKA}.,distance(cameraPosition.xz,instanceMatrix[3].xz));`); }; matMiasto.customProgramCacheKey = () => 'las-miasto';
    const krzyz = (() => {
      const g = THREE.mergeGeometries([0, Math.PI / 2].map(k => new THREE.PlaneGeometry(.5, 1).translate(0, .5, 0).rotateY(k))), uv = g.attributes.uv, nor = g.attributes.normal, p = g.attributes.position;
      for (let k = 0; k < uv.count; k++) { uv.setXY(k, uv.getX(k) / 4, uv.getY(k) / 2); const n = new V3(p.getX(k) * .5, .06, p.getZ(k) * .5).normalize(); nor.setXYZ(k, n.x, n.y, n.z); }
      return g;
    })();
    /* liściaste (złote) rzadziej niż iglaste */
    const zlote = new Set([1, 4]), iglaste = wzory.map((_, i) => i).filter(i => !zlote.has(i));
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), os = new V3(0, 1, 0), poz = new V3(), sk = new V3();
    const spis = T.drzewa.map((t, n) => { const l = T.los(n, 77); return { d: t, x: t.x, z: t.z, w: l < .12 ? (l < .06 ? 1 : 4) : iglaste[Math.floor(T.los(n, 78) * iglaste.length)], M: M.compose(poz.set(t.x, t.y - .3, t.z), q.setFromAxisAngle(os, t.o * 6.28), sk.set(t.w, t.w, t.w)).clone() }; });
    const pola = new Map(); for (const t of spis) { const m = t.d.miasto === 'tylko', B = m ? 1250 : 4000, k = [Math.floor(t.x / B), Math.floor(t.z / B), ...(m ? ['m'] : [])].join(); pola.has(k) ? pola.get(k).push(t) : pola.set(k, [t]); }
    for (const l of pola.values()) { const g = new THREE.BufferGeometry().setIndex(krzyz.index), kafel = new Float32Array(l.length * 2); for (const [n, a] of Object.entries(krzyz.attributes)) g.setAttribute(n, a); g.setAttribute('kafel', new THREE.InstancedBufferAttribute(kafel, 2)); const s = new THREE.InstancedMesh(g, l[0].d.miasto === 'tylko' ? matMiasto : matDal, l.length); l.forEach((t, i) => { s.setMatrixAt(i, t.M); kafel[i * 2] = t.w % 4 / 4; kafel[i * 2 + 1] = (t.w >> 2) / 2; }); s.computeBoundingSphere(); grupa.add(s); }
    const miejskie = grupa.children.filter(s => s.material === matMiasto);
    const blisko = wzory.map((g, i) => { const s = new THREE.InstancedMesh(g, mat, Math.max(1, spis.filter(t => t.w === i).length)); s.count = 0; s.castShadow = true; s.frustumCulled = false; s.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grupa.add(s); return s; });
    const srodek = new V3(1e9, 0, 0);
    /* drzewa z miejsca, gdzie stoi miasto, znikają (rozmiar zero) i wracają */
    { const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), wM = []; let nr = 0; for (const l of pola.values()) { const s = grupa.children[nr++]; l.forEach((t, i) => { if (t.d.miasto) wM.push({ t, s, i, M: t.M }); }); }
      T.miasto.drzewa(tak => { for (const w of wM) { w.t.M = T.miasto.widac(w.t.d, tak) ? w.M : ZERO; w.s.setMatrixAt(w.i, w.t.M); w.s.instanceMatrix.needsUpdate = true; } srodek.x = 1e9; }); }
    return {
      grupa,
      klatka(kam) {
        for (const s of miejskie) { const c = s.boundingSphere; s.visible = T.miasto.wl && Math.hypot(kam.x - c.center.x, kam.z - c.center.z) - c.radius < ZNIKA; }
        if (Math.hypot(kam.x - srodek.x, kam.z - srodek.z) < ZAPAS * .8) return;
        srodek.copy(kam); const ile = blisko.map(() => 0), R2 = (GRANICA + ZAPAS) ** 2;
        for (const t of spis) if ((t.x - kam.x) ** 2 + (t.z - kam.z) ** 2 < (t.d.w < 12 ? (GRANICA * (t.d.w * t.d.w / 143) ** 2 + ZAPAS) ** 2 : R2)) blisko[t.w].setMatrixAt(ile[t.w]++, t.M);
        blisko.forEach((s, i) => { s.count = ile[i]; s.visible = ile[i] > 0; s.instanceMatrix.clearUpdateRanges(); s.instanceMatrix.addUpdateRange(0, ile[i] * 16); s.instanceMatrix.needsUpdate = true; });
      },
    };
  }

  /* najpierw sama głębia (bez koloru), potem kolor: karta liczy drogi połysk i cienie tylko dla tego, co naprawdę widać */
  function glebia(gra) {
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), gr = new THREE.Group(), zestawy = [], jety = [];
    /* samolot: wszystkie części naraz, osobno wersja widziana z zewnątrz i z kokpitu */
    const matJ = new THREE.ShaderMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2, uniforms: {}, vertexShader: 'uniform mat4 cz[CZESCI]; attribute float czesc; void main(){ gl_Position=projectionMatrix*(cz[int(czesc+.5)]*vec4(position,1.)); }', fragmentShader: 'void main(){ gl_FragColor=vec4(0.); }' });
    gr.name = 'sama glebia'; gr.matrixWorldAutoUpdate = false; gra.scena.add(gr);
    const widac = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    return {
      gr,
      dodajJet(jet) {
        const l = []; jet.gr.traverse(o => { if (o.isMesh && !o.material.transparent && !o.material.alphaTest && o.material.isMeshStandardMaterial) { o.renderOrder = -6; l.push(o); } });
        for (const w of ['zew', 'kok']) { const k = L.razem(l.map(o => ({ o, g: o.userData[w] || o.userData.zew || o.geometry })), matJ, true); k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; k.renderOrder = -7; gr.add(k); jety.push({ jet, k, kokpit: w === 'kok' }); }
      },
      dodaj(korzen) {
        const l = []; korzen.traverse(o => { if (!o.isMesh || o.material.transparent || o.material.alphaTest || !(o.material.isMeshStandardMaterial || o.material.isMeshLambertMaterial)) return; const k = new THREE.Mesh(o.geometry, mat); k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; k.matrixWorld = o.matrixWorld; k.renderOrder = -7; o.renderOrder = -6; gr.add(k); l.push([o, k]); });
        zestawy.push([korzen, l]);
      },
      klatka() { for (const j of jety) j.k.visible = j.kokpit === j.jet.zKokpitu && widac(j.jet.gr); for (const [korzen, l] of zestawy) { const w = widac(korzen); for (const [o, k] of l) { k.visible = w && o.visible; k.geometry = o.geometry === o.userData.zewAO ? o.userData.zew : o.userData.lekka || o.geometry; } } },
    };
  }

  async function przygotuj() {
    const gra = L.gra, [sj, sw, sh, sd] = await Promise.all(['f22', 'wieza', 'hangar', 'drzewa'].map(wczytaj));
    await skrypt('uproszczone'); const upr = globalThis.LOT_MODELE.uproszczone; delete globalThis.LOT_MODELE.uproszczone;
    const jet = raptor(sj, upr), lot = lotnisko(sw, sh, upr), drz = las(sd, gra.renderer);
    const ostrosc = Math.min(4, gra.renderer.capabilities.getMaxAnisotropy()), tekstury = new Set();
    for (const g of [jet.gr, lot, drz.grupa]) g.traverse(o => { if (o.isMesh) for (const v of Object.values(o.material)) if (v?.isTexture && !v.isRenderTargetTexture) tekstury.add(v); });
    for (const t of tekstury) { t.anisotropy = ostrosc; gra.renderer.initTexture(t); }

    /* wszystko trafia do sceny od razu, a przełącznik tylko pokazuje i chowa */
    /* w czasie wczytywania są schowane: narysowane przed końcem przygotowań budowałyby swoje shadery dwa razy, po kolei */
    gra.samolot.obiekt.add(jet.gr); gra.scena.add(lot, drz.grupa); jet.gr.visible = lot.visible = drz.grupa.visible = false;
    if (L.ao) { await skrypt('zaciemnienie'); L.ao.modele(jet.gr, lot, globalThis.LOT_MODELE.zaciemnienie); delete globalThis.LOT_MODELE.zaciemnienie; jet.odswiez(); }
    const gl = glebia(gra); gl.dodajJet(jet); gl.dodaj(lot); if (L.kokpit3d) gl.dodaj(L.kokpit3d.grupa);
    const kameraBryl = gra.samolot.kameraZa.clone(), kameraModelu = new V3(0, 4.9, 23.5);   /* większy samolot, kamera trochę dalej */
    const pokaz = tak => {
      gl.gr.visible = jet.gr.visible = lot.visible = drz.grupa.visible = tak; gra.samolot.bryly.visible = gra.swiat.drzewa.visible = !tak;
      for (const o of gra.swiat.lotnisko.userData.zamienne) o.visible = !tak;
      gra.samolot.gotowy = tak ? jet : null; gra.samolot.oko.copy(tak ? jet.oko : gra.samolot.okoBryl); gra.samolot.kameraZa.copy(tak ? kameraModelu : kameraBryl);
      T.przeszkodyModeli(tak);
    };
    await Promise.all([L.hdri?.gotowe, L.miasto?.gotowe]);
    pokaz(true); drz.klatka(gra.kamera.position); L.cienie?.oplecWszystko(); L.roughness?.oplecWszystko(); L.ao?.oplecWszystko(); L.chmury?.oplecWszystko(); L.hdri?.oplecWszystko(); if (L.miasto) L.miasto.grupa.visible = true;
    const budowa = gra.renderer.compileAsync(gra.scena, gra.kamera); pokaz(false); if (L.miasto) L.miasto.grupa.visible = false; await budowa;   /* karta buduje wszystkie naraz, w tym czasie rysuje się samo menu */
    gra.renderer.shadowMap.needsUpdate = true;   /* dawne cienie raz na zapas, żeby ich pierwsze włączenie nie przycięło gry */
    L.efekty.dodaj('modele', { wlacz() { pokaz(true); }, wylacz() { pokaz(false); }, klatka(g) { drz.klatka(g.kamera.position); gl.klatka(); } });
  }

  let stan = 'Wczytuję modele…'; const pisz = () => { napis.textContent = [stan, L.miasto?.bezGrafik && 'Nie udało się wczytać grafik miasta, budynki mają zwykłe kolory.'].filter(Boolean).join(' '); };
  guziki.forEach(g => { g.disabled = true; }); pisz(); L.miasto?.gotowe.then(pisz);
  przygotuj().then(() => { stan = ''; }, e => { console.error(e); stan = 'Nie udało się wczytać modeli, gra działa na prostych bryłach.'; })
    .finally(() => { pisz(); L.miasto?.odslon(); guziki.forEach(g => { g.disabled = false; }); });
})();
