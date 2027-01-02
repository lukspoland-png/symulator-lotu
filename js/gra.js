/* GRA: pętla, sterowanie, kamery, ekrany. */
(function () {
  const L = globalThis.LOT, $ = id => document.getElementById(id);
  $('rok').textContent = new Date().getFullYear();

  $('b-autorzy').onclick = () => { $('autorzy').hidden = false; $('b-autorzy-zamknij').focus(); };
  $('b-autorzy-zamknij').onclick = () => { $('autorzy').hidden = true; $('b-autorzy').focus(); };

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: $('scena'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {
    /* bez WebGL nie ma gry: LOT.gra nie powstaje, a menu mówi, co zrobić */
    $('ekran-opis').textContent = 'Ta przeglądarka nie pokazuje teraz grafiki 3D (WebGL), więc gra nie może się uruchomić. Włącz w ustawieniach przeglądarki akcelerację sprzętową i uruchom przeglądarkę ponownie. Jeśli to nie pomoże, zaktualizuj przeglądarkę i sterownik karty graficznej albo otwórz grę w innej przeglądarce: Chrome, Edge lub Firefox.';
    for (const b of document.querySelectorAll('#ekran .przyciski button')) b.disabled = true;
    $('efekty').hidden = $('fps').hidden = true; throw e;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 0;   /* wzór jest w js/film.js, 0 = wyłączony */
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap;
  const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(60, 1, .8, 45000);
  const swiat = L.zbudujSwiat(scena), samolot = L.zbudujSamolot(), odlamki = L.zbudujOdlamki(scena);
  scena.add(samolot.obiekt);
  const potok = L.nowyPotok(renderer, scena, kamera);

  const gra = L.gra = { renderer, scena, kamera, swiat, samolot, potok, stan: L.fizyka.nowy('pas'), tryb: 'pas', kokpit: false, gramy: false, fps: 0 };

  function rozmiar() { renderer.setSize(innerWidth, innerHeight, false); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); potok.rozmiar(); }
  addEventListener('resize', rozmiar); rozmiar();

  /* ---------- ekrany ---------- */
  let koniecPokazany = false;
  function ekran(tytul, opis, wroc) {
    $('ekran').querySelector('h1').textContent = tytul; $('ekran-opis').textContent = opis;
    $('b-wroc').hidden = !wroc; $('ekran').hidden = false; gra.gramy = false; klawisze.clear();
  }
  function start(tryb) {
    gra.tryb = tryb; gra.stan = L.fizyka.nowy(tryb); gra.gramy = true; koniecPokazany = false; poRozbiciu = 0;
    prosto(); odlamki.ukryj(); obrotKamery.copy(gra.stan.q); $('ekran').hidden = true; $('hud').hidden = false; document.activeElement?.blur();
  }
  const wroc = () => { $('ekran').hidden = true; gra.gramy = true; document.activeElement?.blur(); };
  const pauza = () => { if (gra.gramy) { if (!gra.stan.rozbity) ekran('Pauza', 'Lot jest zatrzymany.', true); } else if (!$('b-wroc').hidden && !$('ekran').hidden) wroc(); };
  $('b-pas').onclick = () => start('pas'); $('b-ladowanie').onclick = () => start('ladowanie'); $('b-wroc').onclick = wroc;
  $('b-miasto').onclick = () => { if (L.efekty.przed) L.efekty.porownaj(); if (!L.teren.miasto.wl) L.efekty.przelacz('miasto', true); start('miasto'); };
  gra.start = start;

  /* ---------- klawiatura ---------- */
  const klawisze = new Set(), k = (...n) => n.some(x => klawisze.has(x)) ? 1 : 0;
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (gra.gramy && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
    if (!$('autorzy').hidden) { if (e.code === 'Escape') $('b-autorzy-zamknij').click(); return; }
    if (!e.repeat) {
      const s = gra.stan;
      if (e.code === 'KeyE') L.efekty.panel();
      if (e.code === 'KeyB') L.efekty.porownaj();
      if (e.code === 'KeyP' || e.code === 'Escape') pauza();
      if (e.code === 'KeyR' && !$('hud').hidden) return start(gra.tryb);
      if (gra.gramy && !s.rozbity) {
        if (e.code === 'KeyC') { gra.kokpit = !gra.kokpit; prosto(); }
        if (e.code === 'KeyV') prosto();
        if (e.code === 'KeyG' && !s.naZiemi) s.podwozieCel = 1 - s.podwozieCel;
        if (e.code === 'KeyF') s.klapyCel = (s.klapyCel + 1) % 3;
      }
    }
    if (gra.gramy) klawisze.add(e.code);
  });
  addEventListener('keyup', e => klawisze.delete(e.code));
  addEventListener('blur', () => { klawisze.clear(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && gra.gramy && !gra.stan.rozbity) pauza(); });
  function ster() {
    const zn = $('odwroc').checked ? -1 : 1;
    return { pochyl: zn * (k('ArrowDown') - k('ArrowUp')), przechyl: k('ArrowRight') - k('ArrowLeft'), odchyl: k('KeyD') - k('KeyA'), ciag: k('KeyW') - k('KeyS'), hamulec: !!k('Space') };
  }

  /* ---------- rozglądanie się z kokpitu ---------- */
  /* y w lewo, p w górę, w radianach względem osi patrzenia na wprost; c* = dokąd głowa zmierza */
  const G1 = Math.PI / 180, glowa = gra.glowa = { y: 0, p: 0, cy: 0, cp: 0, mysz: false }, plotno = $('scena');
  const prosto = () => { glowa.y = glowa.p = glowa.cy = glowa.cp = 0; glowa.mysz = false; };
  const pusc = () => { glowa.mysz = false; };
  const moznaPatrzec = () => gra.gramy && gra.kokpit && !gra.stan.rozbity;
  plotno.addEventListener('pointerdown', e => { if (e.button || !moznaPatrzec()) return; glowa.mysz = true; glowa.cy = glowa.y; glowa.cp = glowa.p; plotno.setPointerCapture(e.pointerId); e.preventDefault(); });
  plotno.addEventListener('pointermove', e => { if (!glowa.mysz) return; if (!(e.buttons & 1)) return pusc(); glowa.cy -= e.movementX * .22 * G1; glowa.cp -= e.movementY * .22 * G1; });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) plotno.addEventListener(n, pusc);
  addEventListener('blur', pusc); plotno.addEventListener('dblclick', () => { if (moznaPatrzec()) prosto(); });
  function ruszGlowa(dt, wzrok) {
    if (!glowa.mysz) { glowa.cy = 100 * G1 * (k('KeyZ') - k('KeyX')); glowa.cp = 0; }
    glowa.cy = Math.max(-130 * G1, Math.min(130 * G1, glowa.cy)); glowa.cp = Math.max(-45 * G1 - wzrok, Math.min(60 * G1 - wzrok, glowa.cp));
    const t = 1 - Math.exp(-dt * (glowa.mysz ? 16 : 7)); glowa.y += (glowa.cy - glowa.y) * t; glowa.p += (glowa.cp - glowa.p) * t;
    if (!glowa.cy && !glowa.cp && Math.abs(glowa.y) + Math.abs(glowa.p) < 1e-3) glowa.y = glowa.p = 0;
  }

  /* ---------- kamera ---------- */
  const obrotGlowy = new THREE.Quaternion(), katGlowy = new THREE.Euler(0, 0, 0, 'YXZ'), obrotKamery = new THREE.Quaternion(), w = new THREE.Vector3(), cel = new THREE.Vector3();
  /* w ciasnym zakręcie między budynkami kamera weszłaby w ścianę: wtedy podjeżdża do samolotu, a potem wolno wraca */
  let blizej = 1; const M = L.teren.miasto;
  function zaSciana(s, dt) {
    let f = 1;
    if (M.wl && M.wKwadracie(s.p.x, s.p.z, 40) && s.p.y < 340) for (let i = 1; i <= 16; i++) { w.copy(s.p).lerp(kamera.position, i / 16); if (M.trafia(w.x, w.y, w.z, 1.2)) { f = Math.max(.3, (i - 1) / 16); break; } }
    blizej = f < blizej ? f : Math.min(f, blizej + dt * .7); if (blizej < 1) { cel.copy(s.p); cel.y += 1.5 * (1 - blizej); kamera.position.lerpVectors(cel, w.copy(kamera.position), blizej); }
  }
  function ustawKamere(s, dt) {
    const kokpit = gra.kokpit && !s.rozbity;
    samolot.widokKokpitu(kokpit); const k3 = kokpit ? samolot.kokpit3d : null, wzrok = k3 ? k3.wzrok : 0;
    if (kokpit) ruszGlowa(dt, wzrok); else if (glowa.y || glowa.p || glowa.mysz) prosto();
    L.hud.widok(!!k3, Math.abs(glowa.y) > .35 || Math.abs(glowa.p) > (k3 ? .5 : .03) || !k3 && Math.abs(glowa.y) > .03, s);
    const fov = kokpit ? 70 : 60, blisko = kokpit ? .3 : .8;
    if (kamera.fov !== fov || kamera.near !== blisko) { kamera.fov = fov; kamera.near = blisko; kamera.updateProjectionMatrix(); }
    if (kokpit) {
      kamera.position.copy(samolot.oko); if (k3) kamera.position.add(k3.przesuniecie); kamera.position.applyQuaternion(s.q).add(s.p);
      kamera.quaternion.copy(s.q); if (wzrok || glowa.y || glowa.p) kamera.quaternion.multiply(obrotGlowy.setFromEuler(katGlowy.set(glowa.p + wzrok, glowa.y, 0)));
      obrotKamery.copy(s.q);
    }
    else {
      obrotKamery.slerp(s.q, 1 - Math.exp(-dt * 4));
      kamera.position.copy(samolot.kameraZa).applyQuaternion(obrotKamery).add(s.p);
      const t = Math.max(L.teren.WODA, L.teren.wysokosc(kamera.position.x, kamera.position.z)) + 1.5; if (kamera.position.y < t) kamera.position.y = t;
      zaSciana(s, dt);
      kamera.up.set(0, 1, 0).applyQuaternion(obrotKamery); cel.set(0, 1.5, -14).applyQuaternion(obrotKamery).add(s.p); kamera.lookAt(cel);
    }
    swiat.niebo.position.copy(kamera.position);
    /* słońce jedzie za samolotem co 2 m, żeby cień nie drżał */
    w.copy(s.p).divideScalar(2).round().multiplyScalar(2); swiat.slonce.target.position.copy(w); swiat.slonce.position.copy(w).addScaledVector(swiat.kierunekSlonca, 400);
  }

  function podpowiedz(s) {
    const V = s.predkosc * 3.6;
    if (s.rozbity) return '';
    if (s.wyladowal) return 'Stoisz. R = od nowa';
    if (s.naZiemi && s.przyziemienie) return 'Przyziemienie! Zdejmij ciąg (S) i hamuj (Spacja)';
    if (s.naZiemi) return s.ciag < .95 && V < 200 ? 'Trzymaj W, aż ciąg dojdzie do 100%' : V < 255 ? 'Rozpędzasz się… oderwanie przy 260 km/h' : 'Teraz trzymaj ↓, żeby unieść nos';
    if (gra.tryb === 'miasto' && s.wLocie < 19) return s.wLocie < 14 ? 'Lecisz nad miasto. Steruj strzałkami, ciąg: W i S' : 'Główna aleja prowadzi prosto przez środek miasta';
    if (gra.tryb === 'pas' && s.podwozieCel && s.wLocie < 12 && s.p.y > 12) return 'Lecisz! Schowaj podwozie: G';
    return '';
  }
  function koniec(s, dt) {
    if (s.rozbity) {
      if (!poRozbiciu) odlamki.start(s);
      if ((poRozbiciu += dt) > 1.8 && !koniecPokazany) { koniecPokazany = true; ekran('Rozbicie', s.rozbity + ' Spróbuj jeszcze raz.', false); }
    } else if (s.wyladowal && !koniecPokazany) {
      koniecPokazany = true; const p = s.przyziemienie, d = p.pion.toFixed(1).replace('.', ',');
      ekran(p.pas ? 'Udane lądowanie!' : 'Wylądowane, ale obok pasa', `Opadanie przy przyziemieniu: ${d} m/s. ${p.pion < 1.5 ? 'Bardzo miękko.' : p.pion < 3.2 ? 'Dobrze.' : 'Twardo, ale w całości.'}`, true);
    }
    if (!s.wyladowal && !s.rozbity) koniecPokazany = false;
  }

  /* ---------- pętla ---------- */
  let poprz = performance.now(), poRozbiciu = 0, klatek = 0, odKiedy = poprz;
  function klatka(teraz) {
    const dt = Math.min(.1, Math.max(0, (teraz - poprz) / 1000)); poprz = teraz;
    const s = gra.stan;
    if (gra.gramy) {
      const st = ster(), n = Math.max(1, Math.ceil(dt * 120)); for (let i = 0; i < n; i++) L.fizyka.krok(s, st, dt / n);
      L.hud.klatka(s, gra.kokpit, innerHeight / kamera.fov); L.hud.podpowiedz(podpowiedz(s)); koniec(s, dt);
    }
    samolot.klatka(s); odlamki.klatka(dt); ustawKamere(s, dt); if (document.readyState !== 'loading') { L.efekty.klatka(dt); potok.rysuj(dt); }   /* zanim dojdą wszystkie efekty, obrazu nie widać, a każdy z nich budowałby shadery od nowa */
    L.dzwiek?.klatka(dt);
    klatek++; if (teraz - odKiedy > 500) { gra.fps = klatek * 1000 / (teraz - odKiedy); $('fps').textContent = 'FPS: ' + Math.round(gra.fps); klatek = 0; odKiedy = teraz; }
    requestAnimationFrame(klatka);
  }
  L.efekty.dodaj('kolor', L.film.efekt); L.efekty.podlacz(gra);
  requestAnimationFrame(klatka);
})();
