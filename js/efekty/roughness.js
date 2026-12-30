/* EFEKT „Roughness”: każdy materiał błyszczy po swojemu i nierówno. 0 = lustro, 1 = zupełny mat.
   Wzory na ziemi korzystają z plam, które i tak liczy szum (js/efekty/szum.js zapisuje je w mrS, tylko gdy ten efekt działa),
   a na samolocie ta sama tekstura szumu jest czytana we współrzędnych samolotu, więc smugi lecą razem z nim.
   Połysk bierze się ze słońca (z cieniem) i z prostego nieba: horyzont, zenit i poświata wokół słońca. Gdy działa HDRI,
   mrNiebo = 0 i odbija się niebo ze zdjęcia, a wartości połysku zostają.
   Przeciw iskrzeniu: tam, gdzie normalna zmienia się szybciej niż piksele, połysk sam robi się szerszy i słabszy. */
(function () {
  const L = globalThis.LOT, gra = L.gra, { renderer: R, scena, kamera, swiat } = gra, M4 = THREE.Matrix4, m = L.materialy;
  let wl = false;
  const U = { mrWl: { value: 0 }, mrSam: { value: new M4() }, mrNiebo: { value: 1 }, mrHor: { value: new THREE.Color() }, mrZen: { value: new THREE.Color() }, mrSlo: { value: new THREE.Color() }, mrGora: { value: new THREE.Vector3(0, 1, 0) }, mrSzum: { value: null } };

  /* ---------- wspólny kod ---------- */
  const WSP = `#define MROUGH
uniform mat4 mrSam; uniform float mrWl,mrStala,mrNiebo; uniform vec3 mrHor,mrZen,mrSlo,mrGora; uniform sampler2D mrSzum;
float mrS=-1.,mrMokro=0.;
/* niebo widziane w kierunku r (układ kamery): pod horyzontem ciemna ziemia, dalej horyzont, zenit i poświata słońca */
vec3 mrNieboKolor(vec3 r,vec3 sl,float sz){ float y=dot(r,mrGora); vec3 c=mix(mrHor*.30,mix(mrHor,mrZen,sqrt(clamp(y,0.,1.))),smoothstep(-.12-sz*.5,.10+sz*.4,y)); float g=max(dot(r,sl),0.); g*=g; g=mix(g*g*g*g*g,g,sz); return c+mrSlo*g*(1.-sz*.6); }
/* ile odbija powierzchnia o danym połysku patrząc pod kątem nv (Karis) */
vec3 mrFres(vec3 f0,float sz,float nv){ vec4 r=sz*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y; vec2 ab=vec2(-1.04,1.04)*a+r.zw; return f0*ab.x+vec3(ab.y); }
`;
  /* każda klasa: kod po roughnessmap_fragment i metalnessmap_fragment; do dyspozycji roughnessFactor, metalnessFactor, diffuseColor, vViewPosition */
  const SAM = 'vec3 sp=(mrSam*vec4(-vViewPosition,1.)).xyz;';
  const JAS = 'float ja=dot(diffuseColor.rgb,vec3(.3,.59,.11));';
  const KLASY = {
    /* wartość policzona przez szum; gdy szum i normal mapy są wyłączone, zostaje stała dla materiału */
    ziemia: () => 'roughnessFactor=mrS>=0.?mrS:mrStala;',
    /* poszycie: satyna, smugi wzdłuż lotu, plamy, każdy panel trochę inny, przy łączeniach i lukach bardziej matowo od brudu */
    poszycie: () => `${SAM} vec4 n1=texture2D(mrSzum,vec2(sp.x*.62+sp.y*.35,sp.z*.085)), n2=texture2D(mrSzum,sp.xz*.23+sp.y*.17);
 float pan=fract(sin(dot(floor(vec2(abs(sp.x)*.9+sp.y*.5,sp.z*.55)),vec2(12.9898,78.233)))*43758.5453);
 roughnessFactor=clamp(.46+(n1.r-.5)*.28+(n2.g-.5)*.22+(pan-.5)*.12-smoothstep(.62,.80,n2.r)*.12,.24,.78); metalnessFactor=min(metalnessFactor,.35);`,
    opona: () => `${SAM} roughnessFactor=.90+(texture2D(mrSzum,sp.yz*.9).r-.5)*.12; metalnessFactor=0.;`,
    golen: () => `${SAM} roughnessFactor=.36+(texture2D(mrSzum,sp.yz*1.3+sp.x).r-.5)*.30; metalnessFactor=max(metalnessFactor,.35);`,
    dysza: () => `${SAM} roughnessFactor=clamp(.74+(texture2D(mrSzum,vec2(atan(sp.y,sp.x)*.5,sp.z*.4)).r-.5)*.40,.5,.95);`,
    czarne: () => `${SAM} roughnessFactor=.70+(texture2D(mrSzum,sp.xz*.6).r-.5)*.20;`,
    szyba: () => `${SAM} roughnessFactor=.07+smoothstep(.55,.85,texture2D(mrSzum,sp.xz*.5).r)*.10;`,
    /* hangar: jedna tekstura na wszystko, więc materiał poznajemy po miejscu na niej i po kolorze */
    hangar: () => `${JAS} vec2 u=vMapUv; float rdza=smoothstep(.02,.07,diffuseColor.r-diffuseColor.b); float bl=texture2D(mrSzum,u*vec2(3.1,5.3)).r;
 float cegla=step(.465,u.y)*step(u.y,.64); float okno=step(.866,u.x)*step(.8,u.y)*(1.-smoothstep(.012,.03,ja));
 roughnessFactor=mix(mix(.68+(bl-.5)*.30,.92,rdza),.93,cegla); roughnessFactor=mix(roughnessFactor,.14+bl*.12,okno); metalnessFactor=0.;`,
    /* wieża ma własną mapę połysku: zostaje, dochodzi brud na szybach i nierówny beton */
    wieza: () => `${JAS} float bl=texture2D(mrSzum,vMapUv*vec2(6.3,4.7)).r, szk=1.-smoothstep(.010,.030,ja); roughnessFactor=mix(clamp(max(roughnessFactor,.55)+(bl-.5)*.24,.45,1.),.10+smoothstep(.45,.8,bl)*.22,szk); metalnessFactor=min(metalnessFactor,.2);`,
    drzewo: () => `float zi=smoothstep(-.005,.02,diffuseColor.g-diffuseColor.r); roughnessFactor=mix(.95,.66,zi);`,
    bryla: () => 'roughnessFactor=mrStala;',
  };
  /* dalej niż piksel: rozrzut normalnych zamienia się w szerszy, spokojny połysk */
  const PRZED_SWIATLEM = `{ vec3 a=dFdx(normal), b=dFdy(normal); float w=min(.22,(dot(a,a)+dot(b,b))*.55); if(mrWl>.5){ roughnessFactor=sqrt(clamp(roughnessFactor*roughnessFactor*roughnessFactor*roughnessFactor+w,0.,1.)); roughnessFactor=sqrt(roughnessFactor); } }
#include <lights_physical_fragment>`;
  const NIEBO = `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
 /* zupełnie matowe powierzchnie (trawa, suchy asfalt) nic nie odbijają, więc nie liczymy */
 if(mrWl*mrNiebo>0.&&material.roughness<.86){ vec3 sl=directionalLights[0].direction, od=reflect(-geometryViewDir,geometryNormal); float nv=saturate(dot(geometryNormal,geometryViewDir));
  reflectedLight.indirectSpecular+=mrNiebo*mrNieboKolor(od,sl,material.roughness)*mrFres(material.specularColorBlended,material.roughness,nv)*(1.-material.roughness)*(1.15-.35*material.roughness)*smoothstep(.86,.72,material.roughness); }
#endif`;
  /* kokpit ma lekki materiał bez połysku: dostaje tani błysk słońca i nieba; jasne metalowe i wytarte części gładsze, plastik i guma matowe */
  const KOKPIT = `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
 if(mrWl>.5){ ${SAM} vec3 kv=normalize(vViewPosition), sl=directionalLights[0].direction, h=normalize(kv+sl); float ja=dot(vColor.rgb,vec3(.3,.59,.11)), bl=texture2D(mrSzum,vec2(sp.x+sp.y*.7,sp.z)*2.7).r;
  float sz=clamp(mix(.82,.34,smoothstep(.13,.42,ja))+(bl-.5)*.22,.22,.95), a2=sz*sz; a2*=a2; float nh=saturate(dot(normal,h)), nl=saturate(dot(normal,sl)), d=nh*nh*(a2-1.)+1.;
  vec3 f=vec3(.04+.22*smoothstep(.30,.45,ja)); reflectedLight.directDiffuse+=directLight.color*nl*f*min(6.,a2/(3.1416*d*d))*.35;
  reflectedLight.indirectDiffuse+=(hdWl>.5?hdOdbicie(reflect(-kv,normal),sz):mrNiebo*mrNieboKolor(reflect(-kv,normal),sl,sz))*mrFres(f,sz,saturate(dot(normal,kv)))*(1.-.7*sz)*.45; }
#endif`;

  /* ---------- dołączanie do materiałów ---------- */
  const oplecione = new Set();
  function oplec(mat, klasa, stala = .9) {
    if (!mat || oplecione.has(mat) || !(mat.isMeshStandardMaterial || klasa === 'kokpit' && mat.isMeshLambertMaterial) || mat === m.chmury) return; oplecione.add(mat);
    const przed = mat.onBeforeCompile, klucz = mat.customProgramCacheKey.bind(mat), kod = klasa === 'kokpit' ? '' : KLASY[klasa](), wlasne = { mrStala: { value: stala } };
    mat.onBeforeCompile = function (s, r) {
      przed.call(mat, s, r); Object.assign(s.uniforms, U, wlasne);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + WSP);
      /* cienie mogły już wstawić własny początek świateł; koniec świateł jest zawsze nietknięty */
      if (klasa === 'kokpit') s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', KOKPIT);
      else s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif(mrWl>.5){ ' + kod + ' }').replace('#include <lights_physical_fragment>', PRZED_SWIATLEM).replace('#include <lights_fragment_end>', NIEBO);
    };
    mat.customProgramCacheKey = () => klucz() + '|rough-' + klasa; mat.needsUpdate = true;
  }
  const JET = { Tyre: 'opona', Glass: 'szyba', material: 'golen', 'Material.009': 'golen', White_disk: 'golen', Gray: 'golen', 'Air_tube.001': 'dysza', 'Air_tube.002': 'dysza', 'Material.005': 'dysza', Grid: 'dysza', Cabin_black: 'czarne', Black: 'czarne', 'Black.001': 'czarne', 'Material.010': 'czarne', 'Material.011': 'czarne', 'Material.012': 'czarne' };
  const STALE = new Map([[m.teren, .96], [m.woda, .16], [m.beton, .9], [m.asfalt, .93], [m.farba, .55], [m.sciana, .88], [m.blacha, .5], [m.okna, .10], [m.brama, .6], [m.czerwony, .6], [m.drzewa, .8], [m.kadlub, .46], [m.kadlubCiemny, .5], [m.dysza, .74], [m.opona, .92], [m.golen, .36], [m.szyba, .07]]);
  function oplecWszystko() {
    for (const [stary, x] of L.powierzchnie.nowe) oplec(x, 'ziemia', STALE.get(stary) ?? .9);
    const j = L.znajdz('odrzutowiec: model'); if (j) j.traverse(o => { if (o.isMesh) oplec(o.material, JET[o.material.name] || 'poszycie'); });
    const lot = L.znajdz('lotnisko: modele'); if (lot) lot.traverse(o => { if (o.isMesh) oplec(o.material, o.material.name.startsWith('hangar') ? 'hangar' : 'wieza'); });
    L.znajdz('drzewa: modele')?.children.forEach(o => oplec(o.material, 'drzewo'));
    L.kokpit3d?.grupa.traverse(o => { if (o.isMesh) oplec(o.material, 'kokpit'); });
    scena.traverse(o => { if (o.isMesh && STALE.has(o.material)) oplec(o.material, 'bryla', STALE.get(o.material)); });
  }

  /* ---------- szkło ekranów w kokpicie: odbicie na cienkiej warstwie przed obrazem, napisy bez zmian ---------- */
  let szkla = null;
  function zrobSzkla() {
    const e = L.kokpit3d?.grupa.children.find(o => o.isMesh && o.material.isMeshBasicMaterial); if (!e || szkla) return;
    szkla = new THREE.Mesh(e.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...U, ...L.hdU, sl: { value: new THREE.Vector3() }, kol: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 p,n,q; void main(){ q=position; vec4 v=modelViewMatrix*vec4(position,1.); p=v.xyz; n=normalMatrix*normal; gl_Position=projectionMatrix*v; }',
      fragmentShader: `varying vec3 p,n,q; uniform vec3 sl,kol;
uniform float hdWl; uniform samplerCube hdMapa;
${WSP}
void main(){ vec3 v=normalize(-p),N=normalize(n); float pal=smoothstep(.60,.78,texture2D(mrSzum,q.xy*vec2(9.,7.)).a)*smoothstep(.45,.6,texture2D(mrSzum,q.xy*2.3+.3).r), sz=.10+pal*.22; vec3 r=reflect(-v,N); float f=.04+.96*pow(1.-clamp(dot(N,v),0.,1.),5.);
 vec3 c=(hdWl>.5?textureLod(hdMapa,(vec4(r,0.)*viewMatrix).xyz,sz*5.).rgb:mrNieboKolor(r,sl,sz))*f*.35+kol*pow(max(dot(r,sl),0.),mix(900.,90.,pal))*.25+mrHor*pal*.006; gl_FragColor=vec4(min(c,vec3(.35)),1.);
#include <colorspace_fragment>
}` }));
    szkla.renderOrder = 5; szkla.visible = false; szkla.name = 'szklo ekranow'; L.kokpit3d.grupa.add(szkla);
  }

  /* ---------- co klatkę ---------- */
  let licznik = 0; const G = new THREE.Vector3(), od = new M4();
  const kol = { zlota: { hor: [.62, .43, .36], zen: [.07, .13, .32], slo: [.85, .48, .18] }, dzien: { hor: [.47, .62, .74], zen: [.10, .25, .52], slo: [.35, .33, .28] } };
  function klatka(g) {
    if (licznik++ % 20 === 0) { oplecWszystko(); zrobSzkla(); } U.mrSzum.value = L.powierzchnie.tex; const k = g.samolot.bezSzyby ? kol.zlota : kol.dzien; U.mrHor.value.setRGB(...k.hor); U.mrZen.value.setRGB(...k.zen); U.mrSlo.value.setRGB(...k.slo);
    kamera.updateMatrixWorld(); g.samolot.obiekt.updateMatrixWorld(true); U.mrSam.value.multiplyMatrices(od.copy(g.samolot.obiekt.matrixWorld).invert(), kamera.matrixWorld); U.mrGora.value.copy(G.set(0, 1, 0).transformDirection(kamera.matrixWorldInverse));
        if (szkla) { szkla.material.uniforms.sl.value.copy(swiat.kierunekSlonca).transformDirection(kamera.matrixWorldInverse); szkla.material.uniforms.kol.value.copy(swiat.slonce.color); }
  }
  function przelacz(tak) { wl = tak; U.mrWl.value = tak ? 1 : 0; oplecWszystko(); if (szkla) szkla.visible = tak; else if (tak) { zrobSzkla(); if (szkla) szkla.visible = true; } }
  L.roughness = { oplecione, U, oplecWszystko, get wl() { return wl; }, przelacz };
  L.efekty.dodaj('roughness', { wlacz() { przelacz(true); }, wylacz() { przelacz(false); }, klatka });
})();
