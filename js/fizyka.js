/* FIZYKA LOTU: bez grafiki. Jednostki SI: metry, sekundy, kilogramy, niutony.
   Osie samolotu: x = prawe skrzydło, y = góra, -z = nos. */
(function () {
  const L = globalThis.LOT, { Vector3, Quaternion, Euler, MathUtils } = THREE, T = L.teren;
  const G = 9.81, ST = Math.PI / 180, ogr = MathUtils.clamp;
  const D = L.dane = {
    masa: 9000, skrzydlo: 36, ciagMax: 75000,
    kolaY: 2.0, kolaZ: .7,                 /* koła główne względem środka samolotu */
    /* obrys F-22, 13,7 x 18,8 m: nos, spód, końcówki i środki skrzydeł, stery na ogonie, czubki stateczników */
    punkty: [[0, -.4, -11.1], [0, -1.2, -2], [0, -1.1, 3], [-6.85, -.55, 2], [6.85, -.55, 2], [-3.6, -.4, -1.4], [3.6, -.4, -1.4], [-2.9, -.35, 7.6], [2.9, -.35, 7.6], [-3.15, 2.6, 3.2], [3.15, 2.6, 3.2]],
  };
  const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), sila = new Vector3(), rozkaz = new Vector3(), qi = new Quaternion(), dq = new Quaternion(), e = new Euler();

  const MIASTO = (() => { const q = .5 * 1.225 * Math.exp(-250 / 8500) * 160 * 160 * D.skrzydlo, r = Math.exp(-250 / 8500 * .7); let kat = 0, ciag = 0; for (let i = 0; i < 20; i++) { const CL = .12 + 3.6 * kat; ciag = q * (.021 + .11 * CL * CL) / Math.cos(kat) / (D.ciagMax * r); kat = ((D.masa * G - ciag * D.ciagMax * r * Math.sin(kat)) / q - .12) / 3.6; } return { kat, ciag }; })();

  function nowy(tryb) {
    const s = {
      p: new Vector3(0, D.kolaY, 1330), v: new Vector3(), q: new Quaternion(), w: new Vector3(),
      ciag: 0, silnik: 0, podwozieCel: 1, podwozie: 1, klapyCel: 0, klapy: 0, hamulec: 0,
      naZiemi: true, rozbity: null, wyladowal: false, wLocie: 0, przyziemienie: null, przyziemiono: 0,
      alfa: 0, g: 1, predkosc: 0, przeciagniecie: false, ster: { x: 0, y: 0, z: 0 },
    };
    if (tryb === 'ladowanie') {
      s.p.set(0, 235, 5400); s.v.set(0, -3.9, -78); s.q.setFromEuler(new Euler(-1 * ST, 0, 0));
      s.ciag = s.silnik = .2; s.klapyCel = s.klapy = 2; s.naZiemi = false; s.wLocie = 10;
    }
    /* lot poziomy z ciągiem i kątem natarcia dobranymi do tej prędkości, wprost w główną aleję miasta */
    if (tryb === 'miasto') {
      s.p.set(0, 250, -1700); s.v.set(0, 0, -160); s.q.setFromEuler(new Euler(MIASTO.kat, 0, 0));
      s.ciag = s.silnik = MIASTO.ciag; s.podwozie = s.podwozieCel = 0; s.naZiemi = false; s.wLocie = 10; s.predkosc = 160;
    }
    return s;
  }

  /* ster: pochyl (+ nos w górę), przechyl (+ w prawo), odchyl (+ w prawo), ciag (-1..1), hamulec */
  function krok(s, ster, dt) {
    if (s.rozbity) return;
    s.ciag = ogr(s.ciag + ster.ciag * .45 * dt, 0, 1);
    s.silnik += (s.ciag - s.silnik) * Math.min(1, dt * 1.6);
    s.podwozie += ogr(s.podwozieCel - s.podwozie, -dt / 2.5, dt / 2.5);
    s.klapy += ogr(s.klapyCel - s.klapy, -dt * .6, dt * .6);
    s.hamulec += ((ster.hamulec ? 1 : 0) - s.hamulec) * Math.min(1, dt * 5);
    const wyg = Math.min(1, dt * 7);
    s.ster.x += (ster.pochyl - s.ster.x) * wyg; s.ster.y += (ster.odchyl - s.ster.y) * wyg; s.ster.z += (ster.przechyl - s.ster.z) * wyg;

    /* powietrze */
    const V = s.v.length(), gest = 1.225 * Math.exp(-Math.max(0, s.p.y) / 8500), q = .5 * gest * V * V;
    qi.copy(s.q).invert(); const vb = v1.copy(s.v).applyQuaternion(qi);
    const alfa = V > 3 ? Math.atan2(-vb.y, -vb.z) : 0, beta = V > 3 ? Math.atan2(vb.x, Math.max(1, -vb.z)) : 0;
    const klapCL = .24 * s.klapy, prog = 17 * ST;
    let CL = .12 + klapCL + 3.6 * ogr(alfa, -prog, prog);
    if (Math.abs(alfa) > prog) CL *= Math.max(.25, 1 - (Math.abs(alfa) - prog) * 3.5);
    const M = V / 330;
    const CD = .021 + .11 * CL * CL + .022 * s.podwozie + .028 * s.klapy + .07 * s.hamulec + .045 * T.gladko(.92, 1.1, M) + (Math.abs(alfa) > prog ? .5 * Math.sin(Math.abs(alfa)) : 0);
    s.alfa = alfa; s.predkosc = V; s.przeciagniecie = !s.naZiemi && alfa > 15.5 * ST;

    sila.set(0, 0, 0);
    if (V > .5) {
      const kier = v2.copy(s.v).divideScalar(V), prawo = v3.set(1, 0, 0).applyQuaternion(s.q);
      sila.addScaledVector(kier, -q * D.skrzydlo * CD);
      sila.addScaledVector(prawo, -q * D.skrzydlo * .9 * ogr(beta, -.5, .5));
      sila.addScaledVector(prawo.cross(kier).normalize(), q * D.skrzydlo * CL);
    }
    v2.set(0, 0, -1).applyQuaternion(s.q);
    sila.addScaledVector(v2, D.ciagMax * s.silnik * Math.pow(gest / 1.225, .7));
    const gora = v3.set(0, 1, 0).applyQuaternion(s.q);
    const nacisk = Math.max(0, D.masa * G - sila.y);
    s.g += ((s.naZiemi ? 1 : sila.dot(gora) / (D.masa * G)) - s.g) * Math.min(1, dt * 6);
    s.v.addScaledVector(sila, dt / D.masa); s.v.y -= G * dt;
    /* poduszka powietrzna tuż nad ziemią: łagodzi opadanie przed przyziemieniem */
    const nisko = s.p.y - T.wysokosc(s.p.x, s.p.z) - D.kolaY;
    if (!s.naZiemi && s.podwozie > .95 && nisko < 10 && s.v.y < 0 && V > 45) s.v.y *= Math.exp(-.9 * (1 - Math.max(0, nisko) / 10) * dt);

    const moc = ogr(q / 2600, 0, 1);
    if (s.naZiemi) {
      /* toczenie: przyczepność kół, hamulce, kierowanie, unoszenie nosa */
      e.setFromQuaternion(s.q, 'YXZ');
      const vh = Math.hypot(s.v.x, s.v.z), skret = ogr(ster.odchyl + ster.przechyl, -1, 1);
      e.y -= skret * .55 * Math.min(1, vh / 6) / (1 + vh / 18) * dt;
      e.z *= Math.exp(-6 * dt);
      const unos = s.ster.x > .05 ? s.ster.x * .28 * ogr((V - 45) / 20, 0, 1) : 0;
      e.x = ogr(e.x + (unos > 0 ? unos : -.12) * dt, 0, 12 * ST);
      s.q.setFromEuler(e); s.w.set(0, 0, 0);
      const przod = v2.set(-Math.sin(e.y), 0, -Math.cos(e.y));
      let vp = s.v.x * przod.x + s.v.z * przod.z;
      let bx = s.v.x - przod.x * vp, bz = s.v.z - przod.z * vp;
      const trzyma = Math.exp(-6 * dt); bx *= trzyma; bz *= trzyma;
      const mu = (T.utwardzone(s.p.x, s.p.z) ? .018 : .07) + .45 * s.hamulec, hamuj = mu * nacisk / D.masa * dt;
      vp = Math.abs(vp) <= hamuj ? 0 : vp - Math.sign(vp) * hamuj;
      s.v.x = przod.x * vp + bx; s.v.z = przod.z * vp + bz;
    } else {
      const wMax = Math.min(.5, 6.5 * G / Math.max(V, 1));
      let poch = s.ster.x * wMax * moc * (1 - .45 * s.podwozie);   /* z podwoziem stery są spokojniejsze, łatwiej wylądować */
      if (poch > 0) poch *= ogr(1 - (alfa - 11 * ST) / (6 * ST), 0, 1);
      if (alfa > 14 * ST) poch -= (alfa - 14 * ST) * 3;
      if (alfa < -7 * ST) poch -= (alfa + 7 * ST) * 3;
      rozkaz.set(poch, -s.ster.y * .3 * moc - beta * 1.6 * moc, -s.ster.z * 2.3 * moc);
      /* skoordynowany zakręt: samolot sam skręca, gdy jest przechylony */
      const pr = v2.set(1, 0, 0).applyQuaternion(s.q), sinP = -pr.y, ku = gora.y;
      if (ku > .2 && V > 45) rozkaz.add(v2.set(0, -G * ogr(sinP / ku, -2.5, 2.5) / V, 0).applyQuaternion(qi));
      s.w.lerp(rozkaz, Math.min(1, dt * 6));
      const kat = s.w.length() * dt;
      if (kat > 1e-9) s.q.multiply(dq.setFromAxisAngle(v2.copy(s.w).normalize(), kat)).normalize();
    }

    s.p.addScaledVector(s.v, dt);
    ziemia(s, dt);
  }

  function ziemia(s, dt) {
    const gr = T.wysokosc(s.p.x, s.p.z);
    e.setFromQuaternion(s.q, 'YXZ');
    const kola = D.kolaY * Math.cos(e.x) + D.kolaZ * Math.sin(e.x), h = s.p.y - gr - kola;
    const spad = (T.wysokosc(s.p.x + s.v.x * .1, s.p.z + s.v.z * .1) - gr) / .1;
    if (h <= .02 && s.podwozie > .95 && gr > T.WODA) {
      const pion = s.v.y - spad, V = Math.hypot(s.v.x, s.v.z);
      if (!s.naZiemi) {
        if (pion < -5.5) return rozbij(s, 'Zbyt twarde przyziemienie: ' + (-pion).toFixed(1).replace('.', ',') + ' m/s w dół.');
        if (Math.abs(e.z) > 14 * ST || Math.abs(e.x) > 40 * ST) return rozbij(s, 'Skrzydło uderzyło o ziemię, samolot był za mocno przechylony.');
        if (e.x < -4 * ST) return rozbij(s, 'Samolot uderzył nosem o ziemię.');
        if (s.wLocie > 2) { s.przyziemienie = { pion: -pion, pas: T.naPasie(s.p.x, s.p.z) }; s.przyziemiono = 1; }
      } else if (V > 20 && Math.abs(spad) / V > .16) return rozbij(s, 'Samolot wjechał w zbocze.');
      s.naZiemi = true; s.wLocie = 0;
      s.p.y = gr + kola; s.v.y = Math.max(s.v.y, spad);
      if (s.przyziemienie && V < 1) { s.wyladowal = true; }
    } else {
      if (h > .1) s.naZiemi = false;
      else if (s.naZiemi && h > .02 && s.v.y <= spad) s.p.y = gr + kola;
      if (!s.naZiemi && (s.wLocie += dt) > 2) { s.przyziemienie = null; s.wyladowal = false; }
    }
    /* z wysuniętym podwoziem o przechyle przy ziemi decyduje reguła 14 stopni powyżej, więc końcówki skrzydeł i ogon dostają luz;
       większy na kołach i 2 s po oderwaniu, bo strzałki, które na pasie kierują, w powietrzu od razu przechylają samolot */
    const krzywo = Math.abs(e.z) > 14 * ST, luz = s.wLocie < 2 ? 1.6 : s.podwozie > .95 && !krzywo && h < 1.5 ? .6 : 0;
    for (const k of D.punkty) {
      v2.set(k[0], k[1], k[2]).applyQuaternion(s.q).add(s.p);
      const t = T.wysokosc(v2.x, v2.z);
      if (v2.y < T.WODA && t < T.WODA) return rozbij(s, 'Samolot wpadł do wody.');
      if (v2.y < t - luz) return rozbij(s, s.podwozie > .95 && krzywo && Math.abs(k[0]) > 6 ? 'Skrzydło uderzyło o ziemię, samolot był za mocno przechylony.' : s.podwozie < .95 && s.v.y > -8 && s.p.y < 5 ? 'Podwozie nie było wysunięte.' : 'Samolot uderzył w ziemię.');
      const co = T.przeszkoda(v2.x, v2.y, v2.z);
      if (co) return rozbij(s, co === 'drzewo' ? 'Samolot zahaczył o drzewo.' : 'Samolot uderzył w budynek.');
    }
    if (T.miasto.iglica(s, dt)) return rozbij(s, 'Samolot uderzył w budynek.');
  }
  function rozbij(s, powod) { s.rozbity = powod; s.predkoscUderzenia = s.v.clone(); s.v.set(0, 0, 0); s.silnik = s.ciag = s.predkosc = 0; }

  L.fizyka = { nowy, krok };
})();
