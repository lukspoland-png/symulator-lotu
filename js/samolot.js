/* ODRZUTOWIEC z prostych kształtów: 15 m długości, 10 m rozpiętości. Nos w stronę -z. */
(function () {
  const L = globalThis.LOT, m = L.materialy;

  /* płaski płat o podanym obrysie [x, z] i grubości */
  function plat(obrys, grubosc) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(obrys.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: grubosc, bevelEnabled: false });
    return g.translate(0, 0, -grubosc / 2).rotateX(-Math.PI / 2);
  }
  const siatka = (g, mt, x = 0, y = 0, z = 0) => { const s = new THREE.Mesh(g, mt); s.position.set(x, y, z); s.castShadow = true; return s; };
  const lustro = o => o.map(([x, z]) => [-x, z]).reverse();

  const niewidoczny = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

  L.zbudujSamolot = function () {
    const calosc = new THREE.Group(); calosc.name = 'odrzutowiec';
    const S = new THREE.Group(); S.name = 'proste bryly'; calosc.add(S);
    const przodK = [[0, -8], [.12, -7.7], [.36, -6.8], [.62, -5.4], [.72, -4.6]], tylK = [[.72, -4.6], [.8, -3.8], [.88, -1.5], [.9, 1.5], [.82, 4], [.62, 6.2]];
    const obrot = profil => new THREE.LatheGeometry(profil.map(([r, z]) => new THREE.Vector2(r, z)), 20).rotateX(Math.PI / 2);
    const nos = siatka(obrot(przodK), m.kadlub), kadlub = siatka(obrot(tylK), m.kadlub); nos.name = 'nos'; kadlub.name = 'kadlub'; S.add(nos, kadlub);
    S.add(siatka(new THREE.CylinderGeometry(.6, .5, 1.1, 20, 1, true).rotateX(Math.PI / 2), m.dysza, 0, 0, 6.6), siatka(new THREE.CircleGeometry(.58, 20), m.opona, 0, 0, 6.25));
    for (const k of [-1, 1]) {
      S.add(siatka(new THREE.BoxGeometry(.62, .95, 5), m.kadlub, k * 1.02, -.12, .1));
      S.add(siatka(new THREE.BoxGeometry(.5, .8, .06), m.opona, k * 1.02, -.12, -2.42));
    }
    const oslona = siatka(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(.5, .72, 1.75), m.szyba, 0, .55, -3.7); oslona.name = 'oslona kabiny'; S.add(oslona);

    const ruchome = {}, ster = (nazwa, obrys, gr, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(siatka(plat(obrys, gr), m.kadlubCiemny)); S.add(g); ruchome[nazwa] = g; };
    const skrz = [[.7, -2.4], [4.9, 1.7], [4.9, 2.7], [.7, 2.7]], stat = [[0, -1], [2.1, .5], [2.1, 1.2], [0, 1]];
    for (const [k, zn] of [['P', 1], ['L', -1]]) {
      const o = a => zn > 0 ? a : lustro(a);
      S.add(siatka(plat(o(skrz), .14), m.kadlub));
      ster('klapa' + k, o([[0, 0], [1.8, 0], [1.8, .8], [0, .8]]), .1, zn * .95, 0, 2.72);
      ster('lotka' + k, o([[0, 0], [1.9, 0], [1.9, .6], [0, .6]]), .1, zn * 2.9, 0, 2.72);
      ster('wysokosc' + k, o(stat), .1, zn * .7, 0, 5.4);
    }
    /* statecznik pionowy: ten sam płat postawiony na sztorc */
    const pion = siatka(plat([[0, 2.6], [0, 5.6], [2.9, 6.6], [2.9, 5.3]].reverse(), .14).rotateZ(Math.PI / 2), m.kadlub, 0, .7, 0); pion.name = 'statecznik pionowy'; S.add(pion);
    const kier = new THREE.Group(); kier.position.set(0, .7, 5.65); kier.rotation.x = .33;
    kier.add(siatka(new THREE.BoxGeometry(.1, 2.5, .6), m.kadlubCiemny, 0, 1.35, .25)); S.add(kier); ruchome.kierunek = kier;

    const golenie = [];
    for (const [x, z, r, zwin] of [[0, -4.6, .26, -1], [-1.15, .7, .36, 1], [1.15, .7, .36, 1]]) {
      const g = new THREE.Group(), y = -.45; g.position.set(x, y, z);
      g.add(siatka(new THREE.CylinderGeometry(.07, .07, 1.55 - r, 8), m.golen, 0, -(1.55 - r) / 2, 0), siatka(new THREE.CylinderGeometry(r, r, .24, 16).rotateZ(Math.PI / 2), m.opona, 0, -1.55 + r, 0));
      g.userData.zwin = zwin; S.add(g); golenie.push(g);
    }
    const plomien = new THREE.Mesh(new THREE.ConeGeometry(.45, 3.4, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 1.7), m.plomien); plomien.position.z = 6.7; plomien.name = 'plomien'; S.add(plomien);

    /* wnętrze kabiny, widoczne tylko z kokpitu; oko pilota jest w (0, .98, -3.6) */
    const kabina = new THREE.Group(); kabina.name = 'kokpit'; kabina.visible = false;
    kabina.add(siatka(new THREE.BoxGeometry(1.5, .5, .25).rotateX(-.35), m.kabina, 0, .5, -4.4), siatka(new THREE.TorusGeometry(.62, .018, 6, 28, Math.PI).scale(1, 1.35, 1), m.kabina, 0, .6, -4.5));
    for (const k of [-1, 1]) {
      kabina.add(siatka(new THREE.BoxGeometry(.28, .22, 2.4), m.kabina, k * .7, .45, -3.6));
    }
    for (const x of [-.36, 0, .36]) kabina.add(siatka(new THREE.PlaneGeometry(.28, .2).rotateX(-.35), new THREE.MeshBasicMaterial({ color: x ? 0x1d6b48 : 0x1f5876 }), x, .57, -4.27));
    kabina.traverse(o => { o.castShadow = false; }); calosc.add(kabina);

    return {
      obiekt: calosc, bryly: S, ruchome, kabina, oko: new THREE.Vector3(0, .98, -3.6), okoBryl: new THREE.Vector3(0, .98, -3.6), kameraZa: new THREE.Vector3(0, 4.2, 20),
      kokpit3d: null,   /* tu efekt „Kokpit 3D” wstawia { przesuniecie, wzrok } */
      bezSzyby: false,  /* „Złota godzina”: z kokpitu szyba nie rysuje łuku na niebie */
      gotowy: null,   /* tu efekt „Modele 3D” wstawia { klatka(s), widokKokpitu(tak) } */
      /* z kokpitu kadłub za tablicą jest niewidoczny, ale dalej rzuca cień */
      widokKokpitu(tak) { kabina.visible = tak && !this.gotowy && !this.kokpit3d; if (this.gotowy) this.gotowy.widokKokpitu(tak); oslona.visible = !tak; kadlub.material = tak ? niewidoczny : m.kadlub; },
      klatka(s) {
        calosc.position.copy(s.p); calosc.quaternion.copy(s.q); calosc.visible = !s.rozbity;
        if (this.gotowy) return this.gotowy.klatka(s);
        const kl = s.klapy * .3;
        ruchome.klapaP.rotation.x = ruchome.klapaL.rotation.x = kl;
        ruchome.lotkaP.rotation.x = -s.ster.z * .4; ruchome.lotkaL.rotation.x = s.ster.z * .4;
        ruchome.wysokoscP.rotation.x = -s.ster.x * .3; ruchome.wysokoscL.rotation.x = -s.ster.x * .3;
        kier.rotation.y = s.ster.y * .4;
        for (const g of golenie) { g.rotation.x = g.userData.zwin * (1 - s.podwozie) * 1.55; g.visible = s.podwozie > .02; }
        const f = Math.max(0, (s.silnik - .75) / .25); plomien.visible = f > .02 && !L.plomien?.wl; plomien.scale.set(1, 1, .4 + f * (.75 + .15 * Math.random()));
      },
    };
  };

  /* proste odłamki po rozbiciu */
  L.zbudujOdlamki = function (scena) {
    const g = new THREE.Group(); g.name = 'odlamki'; g.visible = false; scena.add(g);
    const cz = Array.from({ length: 26 }, (_, i) => { const s = siatka(new THREE.BoxGeometry(.4 + i % 4 * .5, .15 + i % 3 * .2, .6 + i % 5 * .5), i % 3 ? m.kadlub : m.kadlubCiemny); s.userData.v = new THREE.Vector3(); g.add(s); return s; });
    return {
      start(s) {
        g.visible = true; const v = s.predkoscUderzenia;
        for (const c of cz) { c.position.copy(s.p); c.position.y += 1; const r = () => Math.random() - .5; c.userData.v.set(v.x * .3 + r() * 30, 6 + Math.random() * 16, v.z * .3 + r() * 30); c.rotation.set(r() * 6, r() * 6, r() * 6); }
      },
      klatka(dt) {
        if (!g.visible) return;
        for (const c of cz) {
          const v = c.userData.v; if (!v.lengthSq()) continue;
          v.y -= 9.81 * dt; c.position.addScaledVector(v, dt); c.rotation.x += v.x * .2 * dt; c.rotation.z += v.z * .2 * dt;
          const t = Math.max(L.teren.WODA - 3, L.teren.wysokosc(c.position.x, c.position.z)) + .2;
          if (c.position.y < t) { c.position.y = t; v.set(0, 0, 0); }
        }
      },
      ukryj() { g.visible = false; },
    };
  };
})();
