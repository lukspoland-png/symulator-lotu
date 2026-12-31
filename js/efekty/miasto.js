/* EFEKT „Miasto”: wieżowce i ulice na wprost pasa. Plan i zderzenia są w js/miasto.js, grafiki w modele/miasto.js (ambientCG, CC0).
   Wszystkie budynki to jedna siatka i jedna tekstura z warstwami, więc karta dostaje jedno polecenie, a procesor nie robi nic dla pojedynczego budynku.
   Na każdej ścianie jest całkowita liczba okien i pięter, dlatego nic nie jest ucięte na rogu ani pod dachem.
   Grunt miasta leży na dokładnie tych samych trójkątach co teren (z przewagą głębi, jak pas), więc nie migocze i nie zmienia wysokości.
   Wyłączone miasto: siatki są ukryte, a drzewa z doliny wracają. */
(function () {
  const L = globalThis.LOT, { renderer: R, scena } = L.gra, T = L.teren, M = T.miasto, V3 = THREE.Vector3, BOK = 512, ILE = 14, DACH = 13;
  const grupa = new THREE.Group(); grupa.name = 'miasto'; grupa.visible = false; grupa.matrixAutoUpdate = false;
  /* warstwa: bok kafla w metrach, piętra, kolumny okien */
  const ELEWACJE = [[38, 10, 16], [45.6, 12, 32], [30.4, 8, 14], [30.4, 8, 16], [43.2, 12, 16], [43.2, 12, 12], [40.8, 12, 12], [115.2, 32, 32], [19.8, 6, 6], [21, 6, 6]];

  /* ---------- tekstury ---------- */
  const warstwy = (bajty, srgb) => { const t = new THREE.DataArrayTexture(bajty, BOK, BOK, ILE); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(4, R.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
  const U = { miK: { value: null }, miM: { value: null }, miU: { value: null }, miB: { value: null }, miG: { value: null }, miSzum: { value: null }, miSwieci: { value: 0 } };
  const wczytane = (async () => {
    const v = globalThis.LOT_WERSJE?.miasto; await new Promise((ok, zle) => { const s = document.createElement('script'); s.src = 'modele/miasto.js' + (v ? '?v=' + v : ''); s.onload = () => { s.remove(); ok(); }; s.onerror = () => zle(new Error('Brak pliku modele/miasto.js')); document.head.append(s); });
    const D = globalThis.LOT_MODELE.miasto; delete globalThis.LOT_MODELE.miasto; const n = BOK * BOK, kolor = new Uint8Array(n * 4 * ILE), mapy = new Uint8Array(n * 4 * ILE);
    const obraz = async t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return createImageBitmap(new Blob([b], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); };
    const pl = document.createElement('canvas'), c = pl.getContext('2d', { willReadFrequently: true }); pl.width = BOK; pl.height = 3 * BOK;
    const obrazy = await Promise.all(D.flat().map(obraz));
    for (let i = 0; i < ILE; i++) {
      c.drawImage(obrazy[2 * i], 0, 0); kolor.set(odwroc(c.getImageData(0, 0, BOK, BOK).data), i * n * 4);
      c.drawImage(obrazy[2 * i + 1], 0, 0); const d = new Uint32Array(c.getImageData(0, 0, BOK, 3 * BOK).data.buffer), w = new Uint32Array(n); for (let k = 0; k < n; k++) w[k] = (d[k] & 255) | (d[k + n] & 255) << 8 | (d[k + 2 * n] & 255) << 16 | 0xff000000; mapy.set(odwroc(new Uint8Array(w.buffer)), i * n * 4);
    }
    U.miK.value = warstwy(kolor, true); U.miM.value = warstwy(mapy, false); R.initTexture(U.miK.value); R.initTexture(U.miM.value);
  })().catch(e => { console.error(e); });
  /* obrazek ma górę na początku, a tekstura liczy piętra od dołu */
  function odwroc(d) { const r = BOK * 4, o = new Uint8Array(d.length); for (let y = 0; y < BOK; y++) o.set(d.subarray((BOK - 1 - y) * r, (BOK - y) * r), y * r); return o; }

  /* ---------- siatka budynków ---------- */
  function bryly() {
    const poz = [], nor = [], uv = [], kol = [], ind = [], kawalki = [], pola = new Map();
    for (const b of M.budynki) { const k = Math.floor((b.min[0] + b.max[0]) / 1000) + ',' + Math.floor((b.min[1] + b.max[1]) / 1000); pola.has(k) ? pola.get(k).push(b) : pola.set(k, [b]); }
    const wierzch = (x, y, z, n, u, v, c, e) => { poz.push(x, y, z); nor.push(...n); uv.push(u, v); kol.push(...c.map(q => Math.min(255, Math.round(q / 1.7 * 255))), e); return poz.length / 3 - 1; };
    for (const l of pola.values()) {
      const start = ind.length, p0 = poz.length, min = new V3(1e9, -1, 1e9), max = new V3(-1e9, 0, -1e9);
      for (const b of l) { min.min({ x: b.min[0], y: -1, z: b.min[1] }); max.max({ x: b.max[0], y: b.h, z: b.max[1] }); b.czesci.forEach((p, nr) => czesc(b, p, b.n * 9 + nr)); }
      kawalki.push({ start, ile: ind.length - start, min, max });
    }
    function czesc(b, p, los0) {
      const { a, b: g, c } = p, obrys = c ? [[a, -g + c], [a, g - c], [a - c, g], [c - a, g], [-a, g - c], [-a, c - g], [c - a, -g], [a - c, -g]] : [[a, -g], [a, g], [-a, g], [-a, -g]], el = ELEWACJE[p.e], h = p.y1 - p.y0;
      const pieter = el ? Math.max(1, Math.round(h / (el[0] / el[1]))) : 1, pasow = el && p.t !== 1 ? Math.min(12, pieter) : 1, dol = p.y0 ? p.y0 : -1.2;
      obrys.forEach(([x0, z0], i) => {
        const [x1, z1] = obrys[(i + 1) % obrys.length], w = Math.hypot(x1 - x0, z1 - z0), kolumn = el ? Math.max(1, Math.round(w / (el[0] / el[2]))) : 1;
        const nach = (1 - p.t) * Math.abs(x0 * (z1 - z0) - z0 * (x1 - x0)) / w / h, m = Math.hypot(1, nach), n = [(z1 - z0) / w / m, nach / m, -(x1 - x0) / w / m];
        const du = el ? Math.floor(T.los(los0, 40 + i) * el[2]) : 0, dv = el ? Math.floor(T.los(los0, 50) * el[1]) : 0; let pop = null;
        for (let k = 0; k <= pasow; k++) {
          const f = k / pasow, s = 1 + (p.t - 1) * f, y = k ? p.y0 + h * f : dol, u = el ? [du / el[2], (du + kolumn) / el[2]] : [0, w / 6], v = el ? (dv + pieter * f) / el[1] : (y - p.y0) / 6;
          const q = [wierzch(p.x + x0 * s, y, p.z + z0 * s, n, u[1], v, b.kolor, p.e), wierzch(p.x + x1 * s, y, p.z + z1 * s, n, u[0], v, b.kolor, p.e)];
          if (pop) ind.push(pop[0], q[0], pop[1], pop[1], q[0], q[1]); pop = q;
        }
      });
      const od = poz.length / 3; for (const [x, z] of obrys) wierzch(p.x + x * p.t, p.y1, p.z + z * p.t, [0, 1, 0], (p.x + x) / 6, (p.z + z) / 6, [.62, .62, .62], DACH);
      for (let i = 2; i < obrys.length; i++) ind.push(od, od + i, od + i - 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('miE', new THREE.BufferAttribute(new Uint8Array(kol), 4)); g.setIndex(new THREE.Uint32BufferAttribute(ind, 1)); return { g, kawalki };
  }
  const matBudynki = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0 }); matBudynki.name = 'miasto: budynki';
  matBudynki.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 miE; varying vec2 miV; varying vec3 miC; flat varying float miL;').replace('#include <uv_vertex>', '#include <uv_vertex>\n miV=uv; miC=miE.rgb*(1.7/255.); miL=miE.a;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray miK,miM; uniform float miSwieci; varying vec2 miV; varying vec3 miC; flat varying float miL;
const vec2 miOk[14]=vec2[14](${[...ELEWACJE.map(e => `vec2(${e[2]}.,${e[1]}.)`), ...Array(4).fill('vec2(1.)')].join()});`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 miT=vec3(miV,miL); vec4 miQ=texture(miM,miT); diffuseColor.rgb=min(texture(miK,miT).rgb*miC,.92);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=max(miQ.r,.07);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=miQ.g;')
      /* zapalone okna: całe, wybrane losowo, zawsze te same; z daleka zostaje średnia, żeby nie migały */
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 if(miSwieci>0.&&miQ.b>.02){ vec2 k=miV*miOk[int(miL+.5)], f=fwidth(k), i=floor(k+.001); float l=fract(sin(dot(i,vec2(12.9898,78.233))+miC.r*91.7)*43758.5453); l=mix(step(l,.4),.4,smoothstep(.35,.9,max(f.x,f.y))); totalEmissiveRadiance+=miSwieci*l*miQ.b*vec3(1.,.62,.28); }`);
  };
  matBudynki.customProgramCacheKey = () => 'miasto-budynki';

  /* ---------- grunt: ulice, chodniki, trawniki ---------- */
  function planUlic() {
    const n = 2 * M.POL, d = new Float32Array(n * 2 * 4);
    [M.X, M.Z].forEach((o, w) => { for (let i = 0; i < n; i++) { const x = i + .5 - M.POL; let nr = 0; o.ulice.forEach((u, k) => { if (Math.abs(x - u.c) - u.pol < Math.abs(x - o.ulice[nr].c) - o.ulice[nr].pol) nr = k; }); const u = o.ulice[nr]; d.set([u.c, u.jezdnia, u.pol, x > u.c ? nr : nr - 1], (w * n + i) * 4); } });
    const t = new THREE.DataTexture(d, n, 2, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; U.miU.value = t;
    /* kwartał: 0 zabudowany w środku miasta, 128 osiedle z trawnikami, 255 skwer */
    const r = new Uint8Array(16 * 16 * 4); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const a = M.X.bloki[i], b = M.Z.bloki[j], daleko = !a || !b || Math.hypot((a.a + a.b) / 2, (b.a + b.b) / 2) > 760; r[(j * 16 + i) * 4] = !a || !b || M.skwery.has(i + ',' + j) ? 255 : daleko ? 128 : 0; }
    const tb = new THREE.DataTexture(r, 16, 16); tb.needsUpdate = true; U.miB.value = tb;
    const g = 128, bg = new Float32Array(g * g); for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) bg[j * g + i] = M.brzeg(((i + .5) / g * 2 - 1) * M.POL, ((j + .5) / g * 2 - 1) * M.POL);
    const tg = new THREE.DataTexture(Uint16Array.from(bg, THREE.DataUtils.toHalfFloat), g, g, THREE.RedFormat, THREE.HalfFloatType); tg.minFilter = tg.magFilter = THREE.LinearFilter; tg.needsUpdate = true; U.miG.value = tg;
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
  const matGrunt = brzeg => {
    const m = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); m.name = 'miasto: grunt' + (brzeg ? ', brzeg' : '');
    if (brzeg) Object.assign(m, { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 miP;').replace('#include <project_vertex>', `#include <project_vertex>\n miP=position.xz-vec2(${M.SX.toFixed(1)},${M.SZ.toFixed(1)});`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define LK_BEZMETALU
#include <common>
precision highp sampler2DArray; uniform sampler2DArray miK; uniform sampler2D miU,miB,miG,miSzum; varying vec2 miP; float miR;
/* jaka część piksela o szerokości w leży po ujemnej stronie granicy */
float miC(float d,float w){ return clamp(.5-d/max(w,.04),0.,1.); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
 vec2 q=miP, gx=dFdx(q), gy=dFdy(q), fw=abs(gx)+abs(gy); ivec2 ii=ivec2(clamp(q+${M.POL}.,0.,${2 * M.POL - 1}.));
 vec4 ux=texelFetch(miU,ivec2(ii.x,0),0), uz=texelFetch(miU,ivec2(ii.y,1),0); vec2 rel=q-vec2(ux.x,uz.x), d=abs(rel); float r=length(q), rr=r-${M.PETLA.r}., dr=abs(rr); vec2 er=q/max(r,1.); float fr=abs(dot(gx,er))+abs(dot(gy,er));
 float gr=${brzeg ? `texture2D(miG,q/${2 * M.POL}.+.5).r` : '999.'}; vec4 sz=texture2D(miSzum,q/83.), sd=texture2D(miSzum,q/611.);
 /* jezdnia w każdym z trzech kierunków, pas zieleni pośrodku szerokich */
 vec3 od=vec3(d.x-ux.y,d.y-uz.y,dr-19.), ff=vec3(fw,fr); vec3 j=vec3(miC(od.x,ff.x),miC(od.y,ff.y),miC(od.z,ff.z)); float jez=1.-(1.-j.x)*(1.-j.y)*(1.-j.z);
 vec3 sr=vec3(ux.y==19.?miC(d.x-4.,ff.x):0.,uz.y==19.?miC(d.y-4.,ff.y):0.,miC(dr-4.,ff.z)); float wolno=min(min(j.x>j.y?od.y:od.x,j.z>.5?min(od.x,od.y):od.z),99.);
 float skrz=j.x*j.y+j.y*j.z+j.x*j.z; float ziel=max(sr.x*(1.-j.y)*(1.-j.z),max(sr.y*(1.-j.x)*(1.-j.z),sr.z*(1.-j.x)*(1.-j.y)));
 /* pasy na jezdni biegną wzdłuż ulicy; na skrzyżowaniu sam asfalt */
 vec2 e1=j.x>=max(j.y,j.z)?vec2(1.,0.):j.y>=j.z?vec2(0.,1.):er, e2=vec2(-e1.y,e1.x); float pop=j.x>=max(j.y,j.z)?d.x-(ux.y==19.?4.:0.):j.y>=j.z?d.y-(uz.y==19.?4.:0.):dr-4., wzd=j.x>=max(j.y,j.z)?q.y:j.y>=j.z?q.x:atan(q.y,q.x)*${(670 * 7.5 / 2 / Math.PI).toFixed(3)};
 vec3 asf=textureGrad(miK,vec3(pop/7.5,wzd/7.5,10.),vec2(dot(gx,e1),dot(gx,e2))/7.5,vec2(dot(gy,e1),dot(gy,e2))/7.5).rgb*.8; asf=mix(asf,vec3(.052,.053,.054)*(.8+.4*sz.b),clamp(skrz*1.2,0.,1.));
 /* przejścia dla pieszych przed skrzyżowaniami, z daleka zlewają się w równą szarość */
 { float ps=j.x>j.y?od.y:od.x, wz=j.x>j.y?rel.x:rel.y, fz=j.x>j.y?fw.x:fw.y, p=miC(abs(ps-4.5)-1.6,j.x>j.y?fw.y:fw.x)*max(j.x,j.y)*(1.-j.z)*(1.-ziel); float t=abs(fract(wz/1.2)-.5)*1.2; asf=mix(asf,vec3(.34),p*mix(miC(t-.3,fz),.5,smoothstep(.5,1.4,fz))); }
 vec3 cho=texture(miK,vec3(q/7.,12.)).rgb*vec3(.50,.51,.53); cho*=.75+.5*sd.r;
 vec3 tra=vec3(.150,.215,.062)*(.55+.55*sz.r+.45*sd.g);
 /* kwartał: chodnik przy ulicy, w środku plac, trawniki osiedla albo skwer ze ścieżkami */
 vec2 bl=vec2(ux.w,uz.w); float typ=texelFetch(miB,ivec2(clamp(bl,0.,15.)),0).r; if(any(lessThan(bl,vec2(0.)))) typ=1.; vec2 wn=d-vec2(ux.z,uz.z); float gl=min(wn.x,wn.y), fm=max(fw.x,fw.y);
 float tr=typ>.2?1.-miC(gl-(typ>.8?1.:3.),fm):0.; if(typ>.8){ float s=min(abs(rel.x-rel.y*.8+20.*(sd.a-.5)),abs(rel.x+rel.y*.9-60.)); tr*=1.-.8*miC(s-1.6,fm); }
 /* zielony pas między jezdnią a chodnikiem na szerokich ulicach i wzdłuż pętli */
 float pas=max(max(ux.y==19.?miC(abs(d.x-33.)-7.,fw.x):0.,uz.y==19.?miC(abs(d.y-33.)-7.,fw.y):0.)*(1.-miC(dr-50.,fr)),miC(abs(dr-34.)-9.,fr)); tr=max(tr,pas);
 vec3 kw=mix(cho,vec3(.30,.30,.29)*(.7+.5*sz.b),miC(abs(min(min(od.x,od.y),od.z)-.15)-.15,fm)); kw=mix(kw,tra,tr*(.82+.18*sz.g)); vec3 c=mix(kw,asf,jez); c=mix(c,tra,ziel);
 float jm=jez*(1.-ziel); miR=mix(mix(.72,1.,tr),.86,jm);
${brzeg ? ` /* skraj: najpierw chodniki i place przechodzą w trawę, dalej ulice kończą się poszarpanym brzegiem na prawdziwej łące */
 float k=gr+(sz.r-.5)*34.+(sd.b-.5)*30.; c=mix(tra,c,max(smoothstep(12.,55.,k),jm*step(0.,k))); diffuseColor.a=clamp(.5+k/max(fm*1.5,2.),0.,1.); if(diffuseColor.a<.03) discard;
` : ''} diffuseColor.rgb=c;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=miR;');
    };
    m.customProgramCacheKey = () => 'miasto-grunt' + brzeg; return m;
  };

  /* ---------- scena ---------- */
  const { g, kawalki } = bryly(), budynki = L.kawalkami(new THREE.Mesh(g, matBudynki), kawalki); budynki.name = 'miasto: budynki'; budynki.userData.kawalki = kawalki; budynki.receiveShadow = true; budynki.renderOrder = -5.5;
  planUlic(); const [srodek, skraj] = plyta(), grunt = new THREE.Mesh(srodek, matGrunt(false)), gruntB = new THREE.Mesh(skraj, matGrunt(true));
  for (const o of [grunt, gruntB]) { o.receiveShadow = true; o.renderOrder = -2; } grupa.add(budynki, grunt, gruntB); scena.add(grupa);
  U.miSzum.value = L.powierzchnie.tex;
  L.miasto = { grupa, budynki, grunt, gruntB, U, gotowe: wczytane, get wl() { return M.wl; } };
  /* zanim dojdą grafiki, obrazu i tak nie widać, a karta budowałaby shadery miasta dwa razy */
  let gotowe = false; wczytane.then(() => { gotowe = true; grupa.visible = M.wl; });
  L.efekty.dodaj('miasto', {
    wlacz(gra) { grupa.visible = gotowe; M.wlacz(true, gra.gramy || gra.stan.wLocie ? gra.stan.p : null); if (L.cienie) L.cienie.mapy.T.gotowa = false; },
    wylacz() { grupa.visible = false; M.wlacz(false); if (L.cienie) L.cienie.mapy.T.gotowa = false; },
    klatka(gra) { if (M.pomijane.size) M.pilnuj(gra.stan.p); U.miSwieci.value = L.chmury?.wl.zlota ? 1.1 : .06; },
  });
})();
