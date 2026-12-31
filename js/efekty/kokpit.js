/* EFEKT „Kokpit 3D”: tablica, konsole, szybka HUD i działające ekrany. Wszystko z geometrii i tekstur liczonych w kodzie.
   Układ: metry, środek (0,0,0) = dawne oko pilota, -z = nos. Nowe oko jest 30 cm dalej i 2 cm wyżej (OKO).
   Wszystkie ekrany są na jednej teksturze (ATLAS). W każdej klatce odświeżany jest tylko jeden mały jej kawałek, na zmianę
   (sztuczny horyzont 20 razy na sekundę, reszta 4-10 razy), bo przesłanie całej naraz gubiło klatkę. Drabinka horyzontu i wektor lotu na szybce HUD
   są liczone w shaderze w każdej klatce, z kierunku patrzenia przez szybkę, więc zgadzają się ze światem za nią. */
(function () {
  const L = globalThis.LOT, T = L.teren, V3 = THREE.Vector3, M4 = THREE.Matrix4, ST = Math.PI / 180;
  const OKO = new V3(0, .02, .3), WZROK = -10 * ST;

  /* ---------- bryły: jedna siatka z kolorem w wierzchołkach ---------- */
  const K = { czern: 0x1a1c1e, tablica: 0x3a4044, ramka: 0x222629, konsola: 0x41484d, sciana: 0x4a5359, podloga: 0x2a2f32, klawisz: 0x868c8e, jasny: 0xb4b9b7, galka: 0x33383b, fotel: 0x3b4034, czerwony: 0xa32a1e, zolty: 0xb08a28, metal: 0x6d7275 };
  function zestaw() {
    const g = [], c = new THREE.Color();
    const z = {
      dodaj(geo, kolor, M) {
        geo = geo.index ? geo.toNonIndexed() : geo; if (M) geo.applyMatrix4(M); c.set(kolor);
        const n = geo.attributes.position.count, t = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(t, i * 3);
        const w = new THREE.BufferGeometry(); w.setAttribute('position', geo.attributes.position); w.setAttribute('normal', geo.attributes.normal); w.setAttribute('color', new THREE.BufferAttribute(t, 3)); g.push(w); return z;
      },
      pudlo(x, y, zz, s, w, d, kolor, M) { return z.dodaj(new THREE.BoxGeometry(s, w, d).translate(x, y, zz), kolor, M); },
      walec(x, y, zz, r1, r2, h, kolor, M, n = 10) { return z.dodaj(new THREE.CylinderGeometry(r1, r2, h, n).rotateX(Math.PI / 2).translate(x, y, zz + h / 2), kolor, M); },
      /* czworokąt z czterech punktów, widoczny z obu stron dzięki materiałowi */
      plat(a, b, cc, d, kolor) { const p = new THREE.BufferGeometry(); p.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...cc, ...a, ...cc, ...d]), 3)); p.computeVertexNormals(); return z.dodaj(p, kolor); },
      siatka(mat) { const s = new THREE.Mesh(THREE.mergeGeometries(g), mat); s.renderOrder = -6; return s; },
    };
    return z;
  }
  const zaokr = (s, w, r, o = new THREE.Shape()) => { const x = s / 2, y = w / 2; o.moveTo(-x + r, -y); o.lineTo(x - r, -y); o.quadraticCurveTo(x, -y, x, -y + r); o.lineTo(x, y - r); o.quadraticCurveTo(x, y, x - r, y); o.lineTo(-x + r, y); o.quadraticCurveTo(-x, y, -x, y - r); o.lineTo(-x, -y + r); o.quadraticCurveTo(-x, -y, -x + r, -y); return o; };

  /* ---------- atlas ekranów ---------- */
  const SK = 1, AW = 1152, AH = 600;
  const EKR = { mapa: [0, 0, 384, 384], lot: [384, 0, 256, 256], stan: [640, 0, 256, 256], silnik: [896, 0, 256, 256], tekst: [384, 256, 256, 216], horyzont: [640, 256, 256, 216], hud: [896, 256, 256, 340], panel: [0, 384, 384, 140], opisy: [0, 526, 384, 74] };
  const OPISY = ['ŚWIATŁA', 'RADIO', 'TLEN', 'KLIMAT', 'NAWIGACJA', 'ZASILANIE'];
  const atlas = new THREE.DataTexture(new Uint8Array(AW * SK * AH * SK * 4), AW * SK, AH * SK, THREE.RGBAFormat);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.flipY = true; atlas.minFilter = atlas.magFilter = THREE.LinearFilter; atlas.generateMipmaps = false; atlas.anisotropy = 4; atlas.needsUpdate = true;
  /* każdy ekran ma własne małe płótno; c = to, na którym właśnie rysujemy */
  const plotna = {}; for (const [n, [x, y, w, h]] of Object.entries(EKR)) { const k = document.createElement('canvas'); k.width = w * SK; k.height = h * SK; plotna[n] = { c: k.getContext('2d', { willReadFrequently: true }), tx: new THREE.Texture(k), gdzie: new THREE.Vector3(x * SK, (AH - y - h) * SK, 0) }; }
  let c = null;

  /* miejsca na tablicy: x, v (w dół od górnej krawędzi), szerokość, wysokość */
  const MIEJSCA = { mapa: [0, .28, .23, .23], lot: [-.25, .27, .17, .17], stan: [.25, .27, .17, .17], silnik: [0, .522, .165, .165], tekst: [-.205, .087, .122, .103], horyzont: [.205, .087, .122, .103] };
  const TABLICA = new M4().makeTranslation(0, -.185, -.44).multiply(new M4().makeRotationX(-18 * ST));

  /* linia ramy owiewki zmierzona na modelu: z, pół szerokości, wysokość */
  const RAMA = [[-1.32, .17, -.44], [-1.2, .25, -.5], [-1, .325, -.53], [-.8, .365, -.545], [-.6, .41, -.5], [-.4, .45, -.44], [-.2, .48, -.385], [0, .5, -.34], [.3, .515, -.3], [.6, .49, -.27], [1, .49, -.24], [1.3, .49, -.22]];

  function zbuduj() {
    const gr = new THREE.Group(); gr.name = 'kokpit 3D'; gr.visible = false;
    const z = zestaw(), P = TABLICA;
    /* płyta tablicy w kształcie z głównego wzoru */
    const ob = [[-.3, 0], [.3, 0], [.43, .17], [.43, .4], [.37, .43], [.125, .43], [.115, .63], [-.115, .63], [-.125, .43], [-.37, .43], [-.43, .4], [-.43, .17]];
    z.dodaj(new THREE.ExtrudeGeometry(new THREE.Shape(ob.map(([x, v]) => new THREE.Vector2(x, -v))), { depth: .03, bevelEnabled: false }).translate(0, 0, -.03), K.tablica, P);
    /* osłona przeciwsłoneczna nad tablicą */
    const listwa = (a, b, g, d, kolor) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); z.dodaj(new THREE.BoxGeometry(l + g * .6, g, d), kolor, P.clone().multiply(new M4().makeTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / 2 - .03)).multiply(new M4().makeRotationZ(Math.atan2(dy, dx)))); };
    listwa([-.3, .006], [.3, .006], .014, .085, K.czern); for (const k of [-1, 1]) { listwa([k * .3, .006], [k * .437, -.17], .014, .085, K.czern); listwa([k * .437, -.17], [k * .437, -.4], .012, .06, K.czern); }
    /* ekrany: ramka z otworem i przyciski dookoła */
    for (const [n, [x, v, s, w]] of Object.entries(MIEJSCA)) {
      const maly = s < .13, r = maly ? .011 : .017, o = zaokr(s + 2 * r, w + 2 * r, .007); o.holes.push(zaokr(s, w, .003, new THREE.Path()));
      z.dodaj(new THREE.ExtrudeGeometry(o, { depth: .012, bevelEnabled: false, curveSegments: 3 }).translate(x, -v, 0), K.ramka, P);
      const ile = maly ? 4 : 5, k1 = maly ? .008 : .011;
      for (let i = 0; i < ile; i++) {
        const t = (i - (ile - 1) / 2) * s / ile;
        for (const k of [-1, 1]) { z.pudlo(x + t, -v + k * (w / 2 + r / 2), .014, k1, .0065, .006, K.klawisz, P); z.pudlo(x + k * (s / 2 + r / 2), -v + t * w / s, .014, .0065, k1, .006, K.klawisz, P); }
      }
      if (!maly) for (const a of [-1, 1]) for (const b of [-1, 1]) z.walec(x + a * (s / 2 + r / 2), -v + b * (w / 2 + r / 2), .012, .0055, .0055, .008, K.galka, P, 8);
    }
    /* panel z klawiszami pod HUD-em */
    z.pudlo(0, -.078, .008, .235, .122, .016, K.ramka, P);
    for (let w = 0; w < 5; w++) for (const k of [-1, 1]) z.pudlo(k * .097, -.032 - w * .0215, .018, .019, .014, .008, K.klawisz, P);
    for (const k of [-1, 1]) z.walec(k * .062, -.0125, .016, .0065, .007, .012, K.galka, P);
    /* pokrętła i lampki między ekranami */
    for (const k of [-1, 1]) { z.walec(k * .395, -.2, 0, .012, .013, .018, K.galka, P, 14); z.walec(k * .395, -.25, 0, .012, .013, .018, K.galka, P, 14); z.pudlo(k * .395, -.31, .006, .02, .03, .012, K.klawisz, P); z.walec(k * .3, -.045, 0, .008, .009, .012, K.galka, P); }
    z.pudlo(-.395, -.355, .006, .022, .022, .012, K.czerwony, P); z.pudlo(.395, -.355, .006, .022, .022, .012, K.zolty, P);

    /* pokład przed tablicą, aż do dziobu owiewki */
    const tg = [[-.3, -.187, -.45], [.3, -.187, -.45]], tb = [[-.437, -.35, -.4], [.437, -.35, -.4]], cz = [0, -.41, -1.36];
    z.plat(tg[0], tg[1], [.17, -.43, -1.32], [-.17, -.43, -1.32], K.czern).plat([-.17, -.43, -1.32], [.17, -.43, -1.32], cz, cz, K.czern);
    for (const k of [0, 1]) { const zn = k ? 1 : -1, R = i => [zn * RAMA[i][1], RAMA[i][2], RAMA[i][0]]; z.plat(tg[k], R(0), R(1), R(2), K.czern).plat(tg[k], R(2), R(3), R(4), K.czern).plat(tg[k], R(4), R(5), tb[k], K.czern); }
    /* burty od ramy do konsol, listwa ramy, skosy między tablicą a burtą */
    const YK = z0 => -.565 - .05 * (z0 + .4);
    for (const zn of [-1, 1]) {
      for (let i = 4; i < RAMA.length - 1; i++) {
        const [z0, x0, y0] = RAMA[i], [z1, x1, y1] = RAMA[i + 1];
        z.plat([zn * (x0 - .02), y0, z0], [zn * (x1 - .02), y1, z1], [zn * (x1 - .05), -1.2, z1], [zn * (x0 - .05), -1.2, z0], K.sciana);
      }
      for (let i = 0; i < RAMA.length - 1; i++) {
        const a = new V3(zn * (RAMA[i][1] - .012), RAMA[i][2] + .004, RAMA[i][0]), b = new V3(zn * (RAMA[i + 1][1] - .012), RAMA[i + 1][2] + .004, RAMA[i + 1][0]), d = b.clone().sub(a);
        z.dodaj(new THREE.BoxGeometry(.034, .022, d.length() + .012), K.czern, new M4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d.normalize()), new V3(1, 1, 1)));
      }
      /* żebra i podłużnica burty */
      for (let i = 5; i < RAMA.length - 1; i++) { const [z0, x0, y0] = RAMA[i]; z.pudlo(zn * (x0 - .032), y0 - .13, z0 + .02, .014, .25, .022, K.konsola); }
      const g1 = new V3(zn * .437, -.17, 0).applyMatrix4(P), g2 = new V3(zn * .437, -.41, 0).applyMatrix4(P);
      z.plat(g1.toArray(), [zn * .47, -.4, -.25], [zn * .47, -.62, -.2], g2.toArray(), K.tablica);
      /* konsola: blat pochylony ku tyłowi, bok do podłogi, panele na blacie */
      const xo = zn * .485, xi = zn * .225, zp = -.36, zt = .75;
      z.plat([xi, YK(zp), zp], [xo, YK(zp), zp], [xo, YK(zt), zt], [xi, YK(zt), zt], K.konsola).plat([xi, YK(zp), zp], [xi, YK(zt), zt], [xi, -1.2, zt], [xi, -1.2, zp], K.sciana).plat([xi, YK(zp), zp], [xo, YK(zp), zp], [xo, -1.2, zp], [xi, -1.2, zp], K.konsola);
    }
    /* podłoga, przegroda z przodu i z tyłu, pedały, fotel (widać go przy patrzeniu do tyłu i w dół) */
    z.plat([-.5, -1.2, -.95], [.5, -1.2, -.95], [.5, -1.2, 1.3], [-.5, -1.2, 1.3], K.podloga).plat([-.5, -.45, -.95], [.5, -.45, -.95], [.5, -1.2, -.95], [-.5, -1.2, -.95], K.czern);
    z.plat([-.49, -.23, 1.28], [.49, -.23, 1.28], [.49, -1.2, 1.28], [-.49, -1.2, 1.28], K.sciana).plat([-.49, -.23, 1.28], [.49, -.23, 1.28], [.49, -.25, .85], [-.49, -.25, .85], K.czern);
    for (const k of [-1, 1]) z.pudlo(k * .12, -1.02, -.78, .1, .16, .02, K.metal, new M4());
    z.pudlo(0, -.86, .32, .42, .1, .46, K.fotel).pudlo(0, -.56, .76, .4, .62, .1, K.fotel).pudlo(0, -.13, .84, .22, .2, .08, K.fotel); for (const k of [-1, 1]) z.pudlo(k * .14, -.4, .83, .03, .5, .04, K.metal);

    /* wyposażenie konsol; k = układ blatu: x wzdłuż szerokości, y do przodu, z w górę */
    const blat = (zn, x, zz) => new M4().makeTranslation(zn * x, YK(zz), zz).multiply(new M4().makeRotationX(-Math.PI / 2 + Math.atan(.05)));
    const tabliczki = [], panel = (zn, zz, s, d, fn) => { const M = blat(zn, .355, zz); if (d > .1) tabliczki.push([M, d / 2 - .0125]); z.pudlo(0, 0, .004, s, d, .008, K.ramka, M); for (const a of [-1, 1]) for (const b of [-1, 1]) z.walec(a * (s / 2 - .008), b * (d / 2 - .008), .008, .003, .003, .002, K.metal, M, 6); fn(M); };
    const przel = (M, x, y) => { z.walec(x, y, .008, .006, .007, .005, K.metal, M, 8); z.dodaj(new THREE.CylinderGeometry(.0035, .0025, .024, 6).rotateX(Math.PI / 2 - .35).translate(x, y + .004, .024), K.jasny, M); };
    const galka = (M, x, y, r = .013) => { z.walec(x, y, .008, r * .9, r, .016, K.galka, M, 14); z.pudlo(x, y + r * .45, .0245, .002, r * .8, .002, K.jasny, M); };
    for (const zn of [-1, 1]) {
      panel(zn, .22, .235, .13, M => { for (let i = 0; i < 5; i++) przel(M, -.09 + i * .045, .018); for (let i = 0; i < 4; i++) galka(M, -.075 + i * .05, -.033); });
      panel(zn, .37, .235, .13, M => { for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) z.pudlo(-.08 + i * .036, (.018 - k * .04), .012, .024, .022, .012, i === 1 && k ? K.czerwony : K.klawisz, M); galka(M, .06, .02, .02); przel(M, .045, -.035); przel(M, .085, -.035); });
      panel(zn, .53, .235, .15, M => { for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) (i + k) % 2 ? galka(M, -.08 + i * .052, .022 - k * .06, .011) : przel(M, -.08 + i * .052, .022 - k * .06); });
    }
    panel(1, -.3, .235, .08, M => { for (let i = 0; i < 4; i++) przel(M, -.085 + i * .032, .01); galka(M, .075, 0, .018); });
    panel(-1, -.3, .235, .08, M => { galka(M, .07, 0, .016); galka(M, .02, 0, .012); });
    /* podstawa drążka i szczelina przepustnicy */
    z.pudlo(.355, YK(-.08) + .008, -.08, .15, .02, .17, K.ramka); z.pudlo(-.355, YK(-.08) + .008, -.08, .2, .02, .3, K.ramka); for (const k of [-1, 1]) z.pudlo(-.355 + k * .03, YK(-.08) + .019, -.08, .008, .004, .27, 0x050506);

    /* gruba zaokrąglona rama HUD i jej podstawa */
    const H = HUD, luk = []; for (let i = 0; i <= 28; i++) { const [x, y] = H.brzeg(i / 28); luk.push(new V3(x, y, H.z)); }
    z.dodaj(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(luk), 44, .0085, 8), K.czern); z.pudlo(0, -.184, H.z - .02, .31, .016, .07, K.czern);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, map: null });
    gr.add(z.siatka(mat));

    /* ekrany: jedna siatka, jedna tekstura */
    const ek = [], naklej = (s, w, x, y, zz, [ax, ay, aw, ah], M) => { const g = new THREE.PlaneGeometry(s, w).translate(x, y, zz), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (ax + uv.getX(i) * aw) / AW, 1 - (ay + (1 - uv.getY(i)) * ah) / AH); ek.push(g.applyMatrix4(M)); };
    for (const [n, [x, v, s, w]] of Object.entries(MIEJSCA)) naklej(s, w, x, -v, .004, EKR[n], P);
    naklej(.155, .1055, 0, -.0755, .0185, EKR.panel, P);
    /* tabliczki na panelach konsol */
    tabliczki.forEach(([M, y], i) => naklej(.07, .0202, -.075, y, .0095, [EKR.opisy[0] + i % 3 * 128, EKR.opisy[1] + (i > 2 ? 37 : 0), 128, 37], M));
    const ekrany = new THREE.Mesh(THREE.mergeGeometries(ek), new THREE.MeshBasicMaterial({ map: atlas, fog: false, toneMapped: false })); ekrany.renderOrder = -6; gr.add(ekrany);

    /* drążek boczny */
    const d = zestaw(); d.dodaj(new THREE.CylinderGeometry(.022, .05, .06, 14).translate(0, .03, 0), K.czern).dodaj(new THREE.CylinderGeometry(.013, .016, .06, 10).translate(0, .08, 0), K.metal);
    const chwyt = new M4().makeTranslation(0, .1, 0).multiply(new M4().makeRotationX(-.16));
    d.dodaj(new THREE.CylinderGeometry(.021, .018, .1, 12).scale(1, 1, 1.25).translate(0, .05, 0), K.galka, chwyt).dodaj(new THREE.SphereGeometry(.026, 12, 8).scale(1.1, .85, 1.3).translate(0, .105, -.002), K.galka, chwyt);
    d.pudlo(0, .045, -.03, .012, .03, .012, K.klawisz, chwyt).dodaj(new THREE.SphereGeometry(.009, 8, 6).translate(-.012, .127, .004), K.jasny, chwyt).dodaj(new THREE.SphereGeometry(.007, 8, 6).translate(.013, .126, .008), K.czerwony, chwyt).pudlo(.0, .115, .03, .014, .012, .01, K.klawisz, chwyt);
    const drazek = d.siatka(mat); drazek.position.set(.355, YK(-.08) + .015, -.08); drazek.name = 'drazek'; gr.add(drazek);
    /* przepustnica: dwa uchwyty na wspólnym wózku, do przodu = więcej ciągu */
    const t = zestaw(); for (const k of [-1, 1]) { t.pudlo(k * .03, .03, 0, .006, .07, .03, K.metal); t.dodaj(new THREE.CylinderGeometry(.03, .032, .062, 12).rotateZ(Math.PI / 2).scale(1, 1, 1.5).translate(k * .032, .085, 0), K.galka); t.pudlo(k * .03, .122, -.012, .018, .008, .018, K.klawisz); }
    t.dodaj(new THREE.SphereGeometry(.009, 8, 6).translate(.068, .09, -.02), K.jasny).dodaj(new THREE.SphereGeometry(.008, 8, 6).translate(.068, .085, .012), K.czerwony);
    const przepustnica = t.siatka(mat); przepustnica.position.set(-.355, YK(-.08) + .015, 0); przepustnica.name = 'przepustnica'; gr.add(przepustnica);
    /* dźwignia podwozia po lewej stronie tablicy: dół = wysunięte */
    const w = zestaw(); w.pudlo(0, 0, .03, .008, .008, .05, K.metal).dodaj(new THREE.CylinderGeometry(.016, .016, .014, 14).rotateZ(Math.PI / 2).translate(0, 0, .06), K.jasny);
    const dzwignia = w.siatka(mat); dzwignia.name = 'dzwignia podwozia'; const uchwyt = new THREE.Group(); uchwyt.applyMatrix4(P.clone().multiply(new M4().makeTranslation(-.352, -.128, 0))); uchwyt.add(dzwignia); gr.add(uchwyt);

    const szybka = new THREE.Mesh(H.geometria(), H.material()); szybka.renderOrder = 20; szybka.name = 'szybka HUD'; gr.add(szybka);
    return { gr, drazek, przepustnica, dzwignia, szybka };
  }

  /* ---------- szybka HUD ---------- */
  const HUD = {
    z: OKO.z - .72, dol: OKO.y - .215, gora: OKO.y + .1, pol: .145,
    /* brzeg szybki: od lewego dołu, łukiem przez górę, do prawego dołu */
    brzeg(t) { const { dol, gora, pol } = this, r = .075, x = pol - .006, h = gora - dol - r, luk = Math.PI * r / 2, pr = 2 * (x - r), l = 2 * h + 2 * luk + pr; let s = t * l;
      if (s < h) return [-pol + .006 * s / h, dol + s]; s -= h; if (s < luk) { const a = s / r; return [-x + r - r * Math.cos(a), gora - r + r * Math.sin(a)]; } s -= luk;
      if (s < pr) return [-x + r + s, gora]; s -= pr; if (s < luk) { const a = s / r; return [x - r + r * Math.sin(a), gora - r + r * Math.cos(a)]; } s -= luk; return [x + .006 * s / h, gora - r - s]; },
    geometria() { const p = []; for (let i = 0; i <= 28; i++) p.push(new THREE.Vector2(...this.brzeg(i / 28))); return new THREE.ShapeGeometry(new THREE.Shape(p)).translate(0, 0, this.z); },
    material() {
      /* stała drabinka: 256 x 2048 punktów na 22,5 x 180 stopni */
      const k = document.createElement('canvas'); k.width = 256; k.height = 2048; const d = k.getContext('2d'), J = 2048 / 180; d.strokeStyle = d.fillStyle = '#fff'; d.lineWidth = 2; d.font = '600 15px Segoe UI,sans-serif'; d.textBaseline = 'middle';
      for (let a = -85; a <= 85; a += 5) { const y = 1024 - a * J, m = a % 10 ? 14 : 22; d.setLineDash(a < 0 ? [6, 4] : []); d.beginPath();
        if (!a) { d.moveTo(70, y); d.lineTo(118, y); d.moveTo(138, y); d.lineTo(186, y); } else { const zn = a > 0 ? 6 : -6; d.moveTo(128 - 16 - m, y + zn); d.lineTo(128 - 16 - m, y); d.lineTo(112, y); d.moveTo(144, y); d.lineTo(144 + m, y); d.lineTo(144 + m, y + zn); } d.stroke();
        if (a && a % 10 === 0) { d.textAlign = 'right'; d.fillText(Math.abs(a), 128 - 42, y); d.textAlign = 'left'; d.fillText(Math.abs(a), 128 + 42, y); } }
      const dr = new THREE.CanvasTexture(k); dr.anisotropy = 4; const [ax, ay, aw, ah] = EKR.hud;
      return new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { atlas: { value: atlas }, drabinka: { value: dr }, R: { value: new THREE.Matrix3() }, lot: { value: new V3(0, 0, -1) }, widac: { value: 0 }, ciemniej: { value: 0 }, oko: { value: OKO }, pole: { value: new THREE.Vector4(ax / AW, 1 - (ay + ah) / AH, aw / AW, ah / AH) }, obrys: { value: new THREE.Vector4(-this.pol, this.dol, 2 * this.pol, this.gora - this.dol) } },
        vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform sampler2D atlas,drabinka; uniform mat3 R; uniform vec3 lot,oko; uniform float widac,ciemniej; uniform vec4 pole,obrys; varying vec3 p;
void main(){
 vec3 k=normalize(p-oko), w=R*k; float el=degrees(asin(clamp(w.y,-1.,1.))), bok=degrees(atan(w.x,-w.z))*sqrt(max(0.,1.-w.y*w.y));
 vec2 ka=degrees(vec2(atan(k.x,-k.z),asin(k.y))); /* kąty względem osi samolotu */
 float a=texture2D(drabinka,vec2(.5+bok/22.5,.5+el/180.)).a*step(abs(bok),7.)*smoothstep(5.6,5.2,abs(ka.x))*smoothstep(4.6,4.1,ka.y)*smoothstep(-14.5,-13.5,ka.y);
 /* wektor lotu: kółko ze skrzydełkami tam, dokąd samolot naprawdę leci */
 vec2 c=ka-degrees(vec2(atan(lot.x,-lot.z),asin(lot.y))); float g=.085,r=length(c);
 float v=smoothstep(g+.05,g,abs(r-.55)); v=max(v,smoothstep(g+.05,g,abs(c.y))*step(.55,abs(c.x))*step(abs(c.x),1.35)); v=max(v,smoothstep(g+.05,g,abs(c.x))*step(.55,c.y)*step(c.y,1.05));
 a=max(a*(1.-smoothstep(1.,.6,r)*widac),v*widac);
 vec2 ua=pole.xy+(p.xy-obrys.xy)/obrys.zw*pole.zw; a=max(a,texture2D(atlas,ua).a);
 /* pod słońce: ciemniejsza szybka i ciemna obwódka liter */
 float ob=0.; if(ciemniej>.5){ vec2 e=1.6*pole.zw/vec2(256.,340.); ob=max(max(texture2D(atlas,ua+vec2(e.x,e.y)).a,texture2D(atlas,ua+vec2(-e.x,e.y)).a),max(texture2D(atlas,ua+vec2(e.x,-e.y)).a,texture2D(atlas,ua-e).a)); }
 vec3 kol=vec3(.02,.86,.14); gl_FragColor=vec4(mix(vec3(.01,.06,.04),kol,a),max(a*.98,mix(.20,mix(.20,.78,ob),ciemniej)));
 #include <colorspace_fragment>
}`,
      });
    },
  };

  /* ---------- rysowanie ekranów ---------- */
  const Z = '#46ff7a', B = '#dfe9ee', N = '#5fb4ff', ZO = '#ffd23c', CZ = '#ff5a46', SZ = '#7f95a0';
  const liczba = (x, n = 0) => x.toFixed(n).replace('.', ',').replace(/^-(0(,0*)?)$/, '$1');
  const nap = (t, x, y, r, kol = B, wyr = 'left', gr = 600) => { c.font = `${gr} ${r}px "Segoe UI",sans-serif`; c.textAlign = wyr; c.fillStyle = kol; c.fillText(t, x, y); };
  const lin = (...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 4) { c.moveTo(p[i], p[i + 1]); c.lineTo(p[i + 2], p[i + 3]); } c.stroke(); };
  function ekran(n, tlo, fn) { const [, , w, h] = EKR[n], p = plotna[n]; c = p.c; c.save(); c.setTransform(SK, 0, 0, SK, 0, 0); if (tlo) { c.fillStyle = tlo; c.fillRect(0, 0, w, h); } else c.clearRect(0, 0, w, h); c.textBaseline = 'middle'; c.lineWidth = 2; fn(w, h); c.restore(); L.gra.renderer.copyTextureToTexture(p.tx, atlas, null, p.gdzie); }

  /* podkład mapy z prawdziwej rzeźby terenu gry: woda, niziny, góry */
  const mapa = document.createElement('canvas'); mapa.width = mapa.height = T.N;
  { const m = mapa.getContext('2d'), o = m.createImageData(T.N, T.N); for (let i = 0; i < T.N * T.N; i++) { const h = T.wys[i], k = h < T.WODA ? [10, 44, 84] : h < 150 ? [12, 34, 26] : h < 450 ? [26, 46, 30] : h < 800 ? [58, 52, 40] : [96, 100, 104]; o.data.set([...k, 255], i * 4); } m.putImageData(o, 0, 0); }

  const przod = new V3(), eu = new THREE.Euler(), qi = new THREE.Quaternion(), qk = new THREE.Quaternion(), vb = new V3(), m4 = new M4(), OSY = new V3(0, 1, 0);
  const dane = {};
  /* wszystko z tego samego stanu gry, z którego korzysta zwykły HUD */
  function policz(s) {
    przod.set(0, 0, -1).applyQuaternion(s.q); eu.setFromQuaternion(s.q, 'YXZ');
    dane.kursR = Math.atan2(przod.x, -przod.z); dane.kurs = Math.round((dane.kursR / ST + 360) % 360) || 360; dane.pochyl = eu.x / ST; dane.przechyl = -eu.z / ST;
    dane.kmh = s.predkosc * 3.6; dane.wys = Math.max(-12, s.p.y - (s.naZiemi ? L.dane.kolaY : 0)); dane.pion = s.v.y;
    dane.odl = Math.hypot(s.p.x, s.p.z); dane.doLot = Math.round((Math.atan2(-s.p.x, s.p.z) / ST + 360) % 360) || 360; return dane;
  }
  const podw = s => s.podwozie > .95 ? ['WYSUNIĘTE', Z] : s.podwozie < .05 ? ['SCHOWANE', B] : ['W RUCHU', ZO];

  let s = null, d = dane, k3 = '';
  const RYSUJ = {
    mapa() { ekran('mapa', '#04101c', (w, h) => {
      const X = w / 2, Y = h / 2 + 14, R = 150, zas = d.odl < 4500 ? 5 : d.odl < 9000 ? 10 : d.odl < 18000 ? 20 : 40, J = R / (zas * 1000);
      c.save(); c.translate(X, Y); c.rotate(-d.kursR); c.scale(J, J); c.translate(-s.p.x, -s.p.z); c.imageSmoothingEnabled = true; const pol = T.BOK / 2 + T.KROK / 2; c.globalAlpha = .85; c.drawImage(mapa, -pol, -pol, 2 * pol, 2 * pol); c.globalAlpha = 1;
      /* pas i droga kołowania w prawdziwym miejscu; pas co najmniej 5 punktów szerokości, żeby było go widać */
      const sz = Math.max(T.PAS.szer, 5 / J); c.fillStyle = '#fff'; c.fillRect(-sz / 2, -T.PAS.dl / 2, sz, T.PAS.dl);
      c.strokeStyle = '#ffffff80'; c.lineWidth = 1.5 / J; c.setLineDash([9 / J, 7 / J]); lin(0, -T.PAS.dl / 2 - 9000, 0, -T.PAS.dl / 2, 0, T.PAS.dl / 2, 0, T.PAS.dl / 2 + 9000); c.restore();
      c.strokeStyle = N; c.lineWidth = 2; for (const r of [R / 2, R]) { c.beginPath(); c.arc(X, Y, r, 0, 7); c.stroke(); }
      for (let a = 0; a < 360; a += 30) { const q = a * ST - d.kursR, x = Math.sin(q), y = -Math.cos(q); lin(X + x * R, Y + y * R, X + x * (R - 9), Y + y * (R - 9)); if (a % 90 === 0) nap('NESW'[a / 90].replace('E', 'E'), X + x * (R - 24), Y + y * (R - 24), 22, a ? N : Z, 'center'); }
      c.fillStyle = ZO; c.beginPath(); c.moveTo(X, Y - 15); c.lineTo(X + 10, Y + 11); c.lineTo(X, Y + 5); c.lineTo(X - 10, Y + 11); c.fill();
      c.fillStyle = '#04101ce0'; c.fillRect(X - 42, 2, 84, 34); c.strokeStyle = Z; c.strokeRect(X - 42, 2, 84, 34); nap(k3 + '°', X + 3, 20, 28, Z, 'center', 700);
      nap(zas + ' km', X + R * .72, Y + R * .8 + 14, 22, N); nap('LOTNISKO', 8, 20, 20, SZ); nap(String(d.doLot).padStart(3, '0') + '°', 8, 44, 25); nap(liczba(d.odl / 1000, 1) + ' km', w - 8, 20, 25, B, 'right');
    }); },
    lot() { ekran('lot', '#04101c', (w, h) => {
      nap('PRĘDKOŚĆ', 10, 18, 21, SZ); nap(liczba(d.kmh), 176, 58, 62, Z, 'right', 700); nap('km/h', 184, 70, 24, SZ);
      c.strokeStyle = '#2a4a5e'; lin(8, 94, w - 8, 94); nap('WYSOKOŚĆ', 10, 112, 21, SZ); nap(liczba(d.wys), 196, 152, 62, Z, 'right', 700); nap('m', 204, 164, 24, SZ);
      lin(8, 188, w - 8, 188); nap('PION', 10, 206, 20, SZ); nap((d.pion > .5 ? '↑' : d.pion < -.5 ? '↓' : '') + liczba(Math.abs(d.pion)) + ' m/s', 10, 234, 28, B); nap('NATARCIE', w - 10, 206, 20, SZ, 'right'); nap(liczba(s.alfa / ST, 1) + '°', w - 10, 234, 28, s.przeciagniecie ? CZ : B, 'right');
    }); },
    stan() { ekran('stan', '#04101c', (w, h) => {
      const [t, k] = podw(s); nap('PODWOZIE', 10, 18, 21, SZ); nap(t, 10, 48, 28, k, 'left', 700);
      /* trzy golenie: dziobowa i dwie główne */
      for (const [x, y] of [[222, 20], [207, 46], [237, 46]]) { c.beginPath(); c.arc(x, y, 10, 0, 7); c.fillStyle = s.podwozie > .95 ? Z : s.podwozie < .05 ? '#1c2c36' : ZO; c.fill(); c.strokeStyle = SZ; c.stroke(); }
      c.strokeStyle = '#2a4a5e'; lin(8, 74, w - 8, 74); nap('KLAPY', 10, 92, 21, SZ); nap(s.klapyCel + ' z 2', 10, 122, 31, Math.abs(s.klapy - s.klapyCel) > .05 ? ZO : B, 'left', 700);
      c.strokeRect(120, 106, 122, 16); c.fillStyle = Z; c.fillRect(122, 108, 118 * s.klapy / 2, 12);
      lin(8, 146, w - 8, 146); nap('HAMULEC', 10, 164, 21, SZ); nap(s.hamulec > .5 ? 'TAK' : 'NIE', 10, 194, 31, s.hamulec > .5 ? ZO : B, 'left', 700); nap('PRZECIĄŻENIE', w - 10, 164, 19, SZ, 'right'); nap(liczba(s.g, 1) + ' g', w - 10, 196, 38, Z, 'right', 700);
      nap('STERY', 10, 236, 20, SZ); c.strokeStyle = SZ; c.strokeRect(206, 214, 38, 38); c.fillStyle = Z; c.fillRect(222 + s.ster.z * 15, 230 + s.ster.x * 15, 6, 6); c.strokeRect(110, 228, 80, 10); c.fillRect(147 + s.ster.y * 36, 229, 6, 8);
    }); },
    silnik() { ekran('silnik', '#04101c', (w, h) => {
      nap('SILNIK', w / 2, 18, 22, SZ, 'center');
      const slup = (x, v, t, k) => { c.strokeStyle = SZ; c.strokeRect(x, 44, 40, 160); for (let i = 1; i < 4; i++) lin(x - 6, 44 + i * 40, x, 44 + i * 40); c.fillStyle = k; c.fillRect(x + 3, 201 - 154 * v, 34, 154 * v); nap(t, x + 20, 224, 20, SZ, 'center'); };
      slup(30, s.ciag, 'DŹWIGNIA', N); slup(186, s.silnik, 'MOC', Z);
      nap(liczba(s.silnik * 100) + '%', w / 2, 104, 40, Z, 'center', 700); nap('ciąg', w / 2, 136, 21, SZ, 'center');
    }); },
    tekst() { ekran('tekst', '#050b08', (w, h) => {
      const l = []; if (L.hud.alarm) l.push([L.hud.alarm, CZ]); const [t, k] = podw(s);
      if (s.rozbity) l.push(['ROZBICIE', CZ]); l.push([s.naZiemi ? 'NA ZIEMI' : 'W LOCIE', Z]); if (Math.abs(d.przechyl) > 60) l.push(['PRZECHYŁ ' + liczba(Math.abs(d.przechyl)) + '°', ZO]);
      if (!s.naZiemi && s.podwozie > .05 && d.kmh > 420) l.push(['SCHOWAJ PODWOZIE', ZO]); if (s.hamulec > .5) l.push(['HAMULEC', ZO]); if (s.klapyCel) l.push(['KLAPY ' + s.klapyCel, B]); if (s.podwozie > .05) l.push(['PODWOZIE ' + (s.podwozie > .95 ? 'WYS.' : '…'), k]);
      nap('KOMUNIKATY', 10, 18, 22, SZ); l.slice(0, 5).forEach(([a, b], i) => nap(a, 10, 52 + i * 35, 27, b, 'left', 700));
    }); },
    horyzont() { ekran('horyzont', '#000', (w, h) => {
      const J = 3.6; c.save(); c.translate(w / 2, h / 2); c.rotate(-d.przechyl * ST); const y = d.pochyl * J; c.fillStyle = '#2f7fd0'; c.fillRect(-300, y - 700, 600, 700); c.fillStyle = '#7a5227'; c.fillRect(-300, y, 600, 700); c.strokeStyle = '#fff'; c.lineWidth = 3; lin(-300, y, 300, y); c.lineWidth = 2;
      for (let a = -80; a <= 80; a += 10) if (a && Math.abs(a - d.pochyl) < 26) { const q = y - a * J, m = a % 20 ? 20 : 36; lin(-m, q, m, q); if (a % 20 === 0) nap(Math.abs(a), m + 6, q, 21, '#fff'); } c.restore();
      c.strokeStyle = ZO; c.lineWidth = 5; lin(w / 2 - 70, h / 2, w / 2 - 28, h / 2, w / 2 + 28, h / 2, w / 2 + 70, h / 2); c.fillStyle = ZO; c.fillRect(w / 2 - 4, h / 2 - 4, 8, 8);
    }); },
    /* napisy na szybce; drabinkę i wektor lotu dokłada shader. 256 x 340 jednostek na całą szybkę */
    /* okienka panelu pod HUD-em */
    panel() { ekran('panel', '#050b08', (w, h) => {
      [['KURS', k3 + '°'], ['LOTNISKO', String(d.doLot).padStart(3, '0') + '°'], ['ODLEGŁOŚĆ', liczba(d.odl / 1000, 1) + ' km'], ['LICZBA MACHA', liczba(s.predkosc / 330, 2)], ['PRZECHYŁ', liczba(Math.abs(d.przechyl)) + '°' + (d.przechyl > .5 ? ' P' : d.przechyl < -.5 ? ' L' : '')]].forEach(([a, b], i) => { const y = 15 + i * 28; if (i) { c.strokeStyle = '#22312a'; lin(0, y - 14, w, y - 14); } nap(a, 10, y, 22, SZ); nap(b, w - 10, y, 25, Z, 'right', 700); });
    }); },
    hud() { ekran('hud', null, (w, h) => {
      const Y0 = 340 * HUD_Y0; c.fillStyle = c.strokeStyle = '#fff';
      const pole = (x, y, sz, t, r) => { c.lineWidth = 2; c.strokeRect(x, y - 16, sz, 32); nap(t, x + sz - 5, y + 1, r, '#fff', 'right', 700); };
      pole(17, Y0 + 62, 62, liczba(d.kmh), 27); pole(w - 79, Y0 + 62, 62, liczba(d.wys), 27); nap('km/h', 19, Y0 + 90, 17, '#fff'); nap('m', w - 19, Y0 + 90, 17, '#fff', 'right');
      nap((d.pion > .5 ? '↑' : d.pion < -.5 ? '↓' : '') + liczba(Math.abs(d.pion)), w - 19, Y0 + 116, 22, '#fff', 'right', 700); nap(liczba(s.g, 1) + ' g', 19, Y0 + 116, 22, '#fff', 'left', 700);
      if (s.podwozie > .05) nap('PODW', 19, Y0 + 176, 19, '#fff', 'left', 700); if (s.klapyCel) nap('KL ' + s.klapyCel, w - 19, Y0 + 176, 19, '#fff', 'right', 700);
      /* kurs: taśma na górze */
      c.save(); c.beginPath(); c.rect(56, 4, 144, 56); c.clip(); for (let a = -20; a <= 20; a++) { const q = Math.round(d.kursR / ST) + a, x = 128 + (q - d.kursR / ST) * 7, m = ((q % 360) + 360) % 360; if (m % 5 === 0) lin(x, 44, x, m % 10 ? 49 : 54); } c.restore();
      c.fillStyle = '#fff'; nap(k3, 128, 27, 26, '#fff', 'center', 700); lin(128, 54, 122, 62, 128, 54, 134, 62);
      /* oś samolotu */
      c.lineWidth = 2.5; lin(113, Y0, 122, Y0, 122, Y0, 128, Y0 + 7, 128, Y0 + 7, 134, Y0, 134, Y0, 143, Y0);
      if (L.hud.alarm) nap(L.hud.alarm, w / 2, Y0 + 204, 24, '#fff', 'center', 700);
    }); },
  };
  const wez = stan => { s = stan; policz(s); k3 = String(d.kurs).padStart(3, '0'); };
  function rysujEkrany(stan) { wez(stan); for (const n in RYSUJ) RYSUJ[n](); }
  /* jeden ekran na klatkę: sztuczny horyzont co 3 klatki (20 razy na sekundę), napisy na szybce co 6, reszta po kolei */
  const RESZTA = ['lot', 'mapa', 'stan', 'silnik', 'mapa', 'panel', 'tekst']; let kolej = 0, rk = 0;
  function rysujCzesc(stan) { const k = kolej++ % 6; wez(stan); RYSUJ[k % 3 === 0 ? 'horyzont' : k === 2 ? 'hud' : RESZTA[rk++ % RESZTA.length]](); }
  /* wysokość osi samolotu (kąt 0) na szybce, licząc od góry */
  const HUD_Y0 = (HUD.gora - OKO.y) / (HUD.gora - HUD.dol);

  const kok = zbuduj(), gra = L.gra, sam = gra.samolot; sam.obiekt.add(kok.gr);
  let czas = 1, wlaczony = false, swiezy = false;
  function klatka(g, dt) {
    const s = g.stan, widac = wlaczony && g.kokpit && !s.rozbity; kok.gr.visible = widac; if (!widac) { swiezy = false; return; }
    kok.gr.position.copy(sam.oko);
    kok.drazek.rotation.set(s.ster.x * .3, 0, -s.ster.z * .3); kok.przepustnica.position.z = .02 - .2 * s.ciag; kok.dzwignia.rotation.x = s.podwozieCel ? .55 : -.55;
    czas += dt; if (!swiezy) { swiezy = true; rysujEkrany(s); } else if (czas > 1 / 70) { czas = 0; rysujCzesc(s); }
    const u = kok.szybka.material.uniforms; przod.set(0, 0, -1).applyQuaternion(s.q);
    qk.setFromAxisAngle(OSY, Math.atan2(przod.x, -przod.z)).multiply(s.q); u.R.value.setFromMatrix4(m4.makeRotationFromQuaternion(qk));
    u.ciemniej.value = sam.bezSzyby ? 1 : 0; u.widac.value = s.predkosc > 15 ? 1 : 0; if (s.predkosc > 15) u.lot.value.copy(s.v).normalize().applyQuaternion(qi.copy(s.q).invert());
  }
  ekran('opisy', '#0b0d0e', () => OPISY.forEach((o, i) => nap(o, 64 + i % 3 * 128, 19 + (i > 2 ? 37 : 0), 21, B, 'center')));
  L.kokpit3d = { grupa: kok.gr, dane, rysuj: rysujEkrany, czesci: kok };
  L.efekty.dodaj('kokpit', {
    wlacz() { wlaczony = true; sam.kokpit3d = { przesuniecie: OKO, wzrok: WZROK }; },
    wylacz() { wlaczony = false; sam.kokpit3d = null; kok.gr.visible = false; },
    klatka,
  });
  /* shadery gotowe z wyprzedzeniem, żeby pierwsze wejście do kokpitu nie przycinało */
  rysujEkrany(gra.stan); const probna = new THREE.Scene(); probna.add(...kok.gr.children.filter(o => o.isMesh).map(o => new THREE.Mesh(o.geometry, o.material)));
  gra.renderer.compileAsync(probna, gra.kamera, gra.scena).catch(e => console.error(e)); gra.renderer.initTexture(atlas); gra.renderer.initTexture(kok.szybka.material.uniforms.drabinka.value);
})();
