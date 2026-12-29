/* EFEKTY: rejestr i panel przełączników. Gotowe efekty są w js/efekty/.
   Jak dołożyć efekt (jeden plik js/efekty/nazwa.js, dopisany w index.html po gra.js):

   LOT.efekty.dodaj('cienie', {
     wlacz(gra)  { ...zmień scenę, materiał albo gra.potok.dodaj(przejscie, kolejnosc)... },
     wylacz(gra) { ...cofnij dokładnie to, co zrobiło wlacz... },
     klatka(gra, dt) { ...opcjonalnie, co klatkę... },
   });
   gra = { renderer, scena, kamera, swiat, samolot, stan, potok }, materiały: LOT.materialy */
(function () {
  const L = globalThis.LOT, $ = id => document.getElementById(id);
  const lista = [['modele', 'Modele 3D'], ['kokpit', 'Kokpit 3D'], ['szum', 'Szum proceduralny'], ['normalne', 'Normal mapy'], ['zlota', 'Złota godzina'], ['chmury', 'Chmury wolumetryczne'], ['smugi', 'Smugi światła'], ['rozblyski', 'Rozbłyski słońca'], ['roughness', 'Roughness'], ['ao', 'Ambient occlusion'], ['hdri', 'HDRI'], ['cienie', 'Miękkie cienie'], ['odbicia', 'Odbicia planarne'], ['czasteczki', 'Cząsteczki'], ['sss', 'Subsurface scattering'], ['motionblur', 'Motion blur'], ['kolor', 'Color grade']]
    .map(([id, nazwa]) => ({ id, nazwa, efekt: null, chce: false, dziala: false }));
  const KLUCZ = 'symulator-lotu-efekty';
  let gra = null, przed = false, zapis = {};
  try { zapis = JSON.parse(localStorage.getItem(KLUCZ)) || {}; } catch { /* brak zapisu */ }

  function ustal() {
    if (!gra) return;
    for (const p of lista) {
      const ma = !!p.efekt && p.chce && !przed;
      if (ma !== p.dziala) { p.dziala = ma; p.efekt[ma ? 'wlacz' : 'wylacz'](gra); }
    }
  }
  function rysuj() {
    const gotowe = lista.filter(p => p.efekt);
    $('efekty-lista').replaceChildren(...lista.map(p => {
      const l = document.createElement('label'), c = document.createElement('input');
      c.type = 'checkbox'; c.checked = p.chce && !!p.efekt; c.disabled = !p.efekt; c.dataset.efekt = p.id;
      c.onchange = () => { const ma = c.checked; c.blur(); gdyGotowe(() => uklad(n => n === p.id ? ma && !przed : dziala(n)), () => E.przelacz(p.id, ma)); };
      l.append(c, p.nazwa); if (!p.efekt) { l.className = 'brak'; const e = document.createElement('em'); e.textContent = 'jeszcze nie ma'; l.append(e); }
      return l;
    }));
    $('porownaj').disabled = !gotowe.length;
    $('porownaj').textContent = przed ? 'Widzisz: PRZED (B)' : 'Porównaj przed / po (B)';
    $('efekty-info').textContent = !gotowe.length ? 'Tu będą włączniki kolejnych ulepszeń grafiki.' : przed ? 'Wszystkie efekty chwilowo wyłączone.' : 'Przycisk na chwilę wyłącza wszystkie efekty.';
    napisz();
  }
  /* PRZYGOTOWANIE PRZEŁĄCZNIKÓW: shadery dla wyłączonych efektów powstają dopiero, gdy gracz otworzy panel (E) albo naciśnie B,
     więc zwykły lot nic za nie nie płaci. Efekt dopisuje do „warianty” funkcję, która odwraca jego stan w shaderach.
     Kliknięcia z tego czasu czekają i wykonują się same. */
  /* „Układ” to stan wszystkich efektów, które zmieniają shadery, np. 110. Raz zbudowany układ przełącza się bez przycięcia. */
  const gotoweUklady = new Set(), kolejki = new Map(), czekaja = []; let wzory = null, chcePanel = false, tlo = null;
  const nazwy = () => Object.keys(E.warianty), dziala = n => lista.find(p => p.id === n).dziala, uklad = f => nazwy().map(n => f(n) ? 1 : 0).join('');
  let popros; const prosba = new Promise(r => { popros = r; }), zacznij = () => { if (!chcePanel) { chcePanel = true; popros(); tlo = [uklad(() => false), ...nazwy().map(k => uklad(n => dziala(n) !== (n === k)))]; } };
  /* dokad = układ po kliknięciu; gdy jest gotowy albo się nie zmienia, przełącznik działa od razu */
  function gdyGotowe(dokad, f) { zacznij(); const u = dokad(); if (u === uklad(dziala) || gotoweUklady.has(u)) return f(); czekaja.push([u, f]); napisz(); }
  function napisz() { if (chcePanel && !E.gotowe) $('efekty-info').textContent = czekaja.length ? 'Przygotowuję przełącznik, zadziała za kilka sekund…' : 'Przygotowuję przełączniki w tle…'; }
  function zbierzWzory() {
    const m = new Map(), bierz = (o, luzem) => { if (!o.isMesh || !L.cienie?.oplecione.has(o.material)) return; const k = [o.material.uuid, !!o.isInstancedMesh, o.receiveShadow].join(); if (!m.has(k)) m.set(k, luzem ? o : Object.assign(o.clone(false), { visible: true })); };
    gra.scena.traverse(o => bierz(o)); L.powierzchnie.warianty().forEach(o => bierz(o, true)); return [...m.values()];
  }
  function przygotowuj() {
    if (!chcePanel) return; const teraz = uklad(dziala);
    /* najpierw to, na co ktoś czeka */
    const u = czekaja.length ? czekaja[0][0] : tlo.find(k => k !== teraz && !gotoweUklady.has(k)); E.gotowe = !u; if (!u) { if (!E.napisane) { E.napisane = true; rysuj(); } return; }
    E.napisane = false; const R = gra.renderer, buduj = o => R.compile(o, gra.kamera, gra.scena), odwroc = () => nazwy().forEach((n, i) => { if (u[i] !== teraz[i]) E.warianty[n](); });
    if (!kolejki.has(u)) kolejki.set(u, [...(wzory ??= zbierzWzory())]); const q = kolejki.get(u);
    const t = performance.now(); while (q.length && performance.now() - t < 7) { const o = q.pop(); odwroc(); buduj(o); odwroc(); buduj(o); }
    if (q.length || !R.info.programs.every(p => p.isReady())) return;
    gotoweUklady.add(u); gotoweUklady.add(teraz); while (czekaja.length && (czekaja[0][0] === u)) czekaja.shift()[1](); rysuj();
  }
  const E = L.efekty = {
    warianty: {}, gotowe: false, prosba,
    lista,
    dodaj(id, efekt) { const p = lista.find(p => p.id === id); if (!p) throw new Error('Nieznany efekt: ' + id); p.efekt = efekt; p.chce = zapis[id] ?? true; ustal(); rysuj(); },
    przelacz(id, ma) { const p = lista.find(p => p.id === id); p.chce = ma; zapis[id] = ma; try { localStorage.setItem(KLUCZ, JSON.stringify(zapis)); } catch { /* tryb prywatny */ } ustal(); rysuj(); },
    porownajGdyGotowe() { gdyGotowe(() => uklad(n => przed && lista.find(p => p.id === n).chce), () => E.porownaj()); },
    porownaj() { if (!lista.some(p => p.efekt)) return; przed = !przed; ustal(); rysuj(); },
    panel() { const t = $('efekty-tresc'); t.hidden = !t.hidden; if (!t.hidden) { zacznij(); napisz(); } $('efekty-tytul').setAttribute('aria-expanded', String(!t.hidden)); },
    podlacz(g) { gra = g; ustal(); rysuj(); },
    klatka(dt) { przygotowuj(); for (const p of lista) if (p.dziala && p.efekt.klatka) p.efekt.klatka(gra, dt); },
  };
  $('efekty-tytul').onclick = e => { E.panel(); e.currentTarget.blur(); };
  $('porownaj').onclick = e => { E.porownajGdyGotowe(); e.currentTarget.blur(); };

  /* POTOK OBRAZU: bez efektów rysuje wprost na ekran; pierwszy dodany efekt ekranowy włącza EffectComposer */
  L.nowyPotok = function (renderer, scena, kamera) {
    const przejscia = []; let kompozytor = null;
    function zbuduj() {
      if (kompozytor) { kompozytor.dispose(); kompozytor = null; }
      if (!przejscia.length) return;
      const r = renderer.getDrawingBufferSize(new THREE.Vector2());
      kompozytor = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(r.x, r.y, { type: THREE.HalfFloatType, samples: 4 }));
      kompozytor.setPixelRatio(1); kompozytor.setSize(r.x, r.y);
      kompozytor.addPass(new THREE.RenderPass(scena, kamera));
      przejscia.sort((a, b) => a.kolejnosc - b.kolejnosc).forEach(p => kompozytor.addPass(p.przejscie));
      kompozytor.addPass(new THREE.OutputPass());
    }
    return {
      dodaj(przejscie, kolejnosc = 50) { przejscia.push({ przejscie, kolejnosc }); zbuduj(); },
      usun(przejscie) { const i = przejscia.findIndex(p => p.przejscie === przejscie); if (i >= 0) { przejscia.splice(i, 1); zbuduj(); } },
      rozmiar: zbuduj,
      rysuj(dt) { kompozytor ? kompozytor.render(dt) : renderer.render(scena, kamera); },
    };
  };
})();
