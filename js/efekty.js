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
  const lista = [['modele', 'Modele 3D'], ['kokpit', 'Kokpit 3D'], ['miasto', 'Miasto'], ['szum', 'Szum proceduralny'], ['normalne', 'Normal mapy'], ['zlota', 'Złota godzina'], ['chmury', 'Chmury wolumetryczne'], ['plomien', 'Płomień silników'], ['smugi', 'Smugi światła'], ['rozblyski', 'Rozbłyski słońca'], ['roughness', 'Roughness'], ['ao', 'Ambient occlusion'], ['hdri', 'HDRI'], ['cienie', 'Miękkie cienie'], ['odbicia', 'Odbicia planarne'], ['czasteczki', 'Cząsteczki'], ['sss', 'Subsurface scattering'], ['motionblur', 'Motion blur'], ['kolor', 'Filmowe kolory']]
    .map(([id, nazwa]) => ({ id, nazwa, efekt: null, chce: false, dziala: false }));
  /* pod wyłączonym efektem: za co odpowiada i krótki opis */
  const OPISY = {
    modele: ['wygląd samolotu, wieży, hangarów i drzew.', 'To szczegółowe modele zrobione przez grafików. Bez nich widać proste bryły, od których gra się zaczęła.'],
    kokpit: ['wnętrze kabiny, gdy patrzysz z kokpitu (klawisz C).', 'Tablica, ekrany i rama szyby są zbudowane w 3D i można się po nich rozglądać. Bez tego widać tylko nos samolotu, a prędkość i wysokość są wypisane na ekranie.'],
    miasto: ['miasto z wieżowcami na wprost pasa.', 'Około 1600 budynków z ulicami i parkami, między którymi można latać. Można się też o nie rozbić. Bez tego jest pusta dolina.'],
    szum: ['nierówny, naturalny wygląd trawy, skał, śniegu, asfaltu i blachy.', 'Gra sama losuje drobne plamy i przebarwienia. Bez nich duże powierzchnie są gładkie i jednolite, jak świeżo pomalowane.'],
    normalne: ['drobne wypukłości i wgłębienia.', 'Światło układa się na nich tak, jakby były prawdziwe, choć kształt jest gładki. Widać to na skałach, trawie, wodzie i łączeniach blach.'],
    zlota: ['porę tuż przed zachodem słońca.', 'Słońce stoi nisko, światło jest ciepłe, a cienie długie. Bez tego jest zwykły jasny dzień.'],
    chmury: ['chmury, które mają prawdziwą grubość.', 'Można przez nie przelecieć, rzucają cień na ziemię, a ich brzegi świecą od słońca.'],
    plomien: ['ogień dopalacza za dyszami.', 'Pojawia się, gdy ciąg przekroczy 75%, i rośnie razem z nim.'],
    smugi: ['promienie słońca przebijające się przez chmury.', 'Widać je, gdy lecisz w stronę słońca, a chmury zasłaniają część światła.'],
    rozblyski: ['odblaski, jakie łapie obiektyw kamery.', 'Pojawiają się, gdy patrzysz w słońce, i znikają, gdy coś je zasłoni.'],
    roughness: ['to, co błyszczy, a co jest matowe.', 'Mokry asfalt i blacha odbijają światło, a trawa i opony nie.'],
    ao: ['ciemniejsze zakamarki.', 'Pod samolotem, przy podwoziu i przy ścianach budynków dochodzi mniej światła. Bez tego te miejsca są za jasne i rzeczy słabiej trzymają się ziemi.'],
    hdri: ['światło i odbicia z prawdziwego nieba.', 'Gra bierze je ze zdjęcia nieba dookoła. Najlepiej widać to o złotej godzinie na pasie, blasze i wodzie.'],
    kolor: ['kolory jak w filmie.', 'Łagodzi rażące światło, ociepla barwy, lekko przyciemnia rogi i dodaje drobne ziarno.'],
    cienie: ['cienie z miękkim brzegiem.', 'Tuż przy samolocie cień jest ostry, a dalej się rozmywa, jak na żywo. Bez tego brzegi są twarde i schodkowe.'],
  };
  const KLUCZ = 'symulator-lotu-efekty';
  let gra = null, przed = false, zapis = {};
  try { zapis = JSON.parse(localStorage.getItem(KLUCZ)) || {}; } catch { /* brak zapisu */ }

  function ustal() {
    if (!gra) return;
    for (const p of lista) {
      const ma = !!p.efekt && p.chce && !przed;
      if (ma !== p.dziala) { p.dziala = ma; p.efekt[ma ? 'wlacz' : 'wylacz'](gra); }
    }
    wybierzKrotkie();
  }
  const pozycje = new Map(), koniecListy = document.createElement('div');   /* wiersze powstają raz, potem zmieniają się tylko zaznaczenia i opisy, więc lista nie skacze */
  function wiersz(p) {
    const w = document.createElement('div'), l = document.createElement('label'), c = document.createElement('input'), o = document.createElement('p'), b = document.createElement('b'), tekst = OPISY[p.id];
    c.type = 'checkbox'; c.dataset.efekt = p.id; o.className = 'opis-efektu'; o.id = 'opis-' + p.id;
    if (tekst) { b.textContent = 'Odpowiada za: '; const d = document.createElement('span'); d.textContent = tekst[1]; o.append(b, tekst[0], d); c.setAttribute('aria-describedby', o.id); }
    c.onchange = () => {
      const ma = c.checked, L1 = $('efekty-lista'), y = w.offsetTop - L1.scrollTop, okno = L1.clientHeight; c.blur(); koniecListy.style.height = 0; E.przelacz(p.id, ma);
      /* opis zniknął na samym dole: brakujące miejsce zostaje puste, żeby kliknięty wiersz nie uciekł spod myszy */
      const cel = w.offsetTop - y; if (cel > 0) koniecListy.style.height = Math.max(0, cel + okno - koniecListy.offsetTop) + 'px'; L1.scrollTop = cel;
    };
    l.append(c, p.nazwa); w.append(l, o); return { w, c, o, tekst };
  }
  function rysuj() {
    const gotowe = lista.filter(p => p.efekt);
    if (pozycje.size !== gotowe.length) { for (const p of gotowe) if (!pozycje.has(p)) pozycje.set(p, wiersz(p)); $('efekty-lista').replaceChildren(...gotowe.map(p => pozycje.get(p).w), koniecListy); }
    for (const p of gotowe) { const x = pozycje.get(p); x.c.checked = p.chce; x.o.hidden = p.chce || !x.tekst; }
    $('porownaj').disabled = !gotowe.length;
    $('porownaj').textContent = przed ? 'Widzisz: PRZED (B)' : 'Porównaj przed / po (B)';
    $('efekty-info').textContent = !gotowe.length ? 'Tu będą włączniki kolejnych ulepszeń grafiki.' : przed ? 'Wszystkie efekty chwilowo wyłączone.' : 'Przycisk na chwilę wyłącza wszystkie efekty.';
  }
  /* Każdy efekt siedzi w shaderach razem z tym, co było przed nim, a przełącznik zmienia tylko jedną liczbę (uniform).
     Dlatego ani otwarcie panelu, ani kliknięcie, ani B niczego nie budują i działają od następnej klatki.

     KRÓTSZE SHADERY: obie wersje naraz kosztują około 1 ms na klatkę. Gdy te efekty są włączone, w pierwszych sekundach gry powstaje
     w tle druga, krótsza wersja każdego shadera, z przełącznikami wpisanymi na stałe. Obraz jest ten sam. Wyłączenie efektu wraca
     do wersji z przełącznikami, która czeka gotowa. */
  const STALE = ['szum', 'normalne', 'cienie', 'roughness', 'ao'], pelne = () => STALE.every(n => lista.find(p => p.id === n).dziala);
  const krotkie = { tak: false, znane: false, objete: new Set(), zrobione: new Map(), doZmiany: [], kolejka: [], od: 0, licznik: 0 };
  function objmij(m) {
    if (krotkie.objete.has(m)) return; krotkie.objete.add(m); const przed = m.onBeforeCompile, klucz = m.customProgramCacheKey;
    m.onBeforeCompile = function (s, r) {
      przed.call(m, s, r); if (!krotkie.tak || s.fragmentShader.startsWith('#undef USE_SHADOWMAP')) return;
      s.vertexShader = '#undef USE_SHADOWMAP\n' + s.vertexShader;
      s.fragmentShader = '#undef USE_SHADOWMAP\n' + s.fragmentShader.replace('uniform float szW,noW;', 'const float szW=1.,noW=1.;').replace('uniform float mcWl,', 'const float mcWl=1.; uniform float ').replace('uniform float mrWl,', 'const float mrWl=1.; uniform float ').replace('uniform float aoWl;', 'const float aoWl=1.;');
    };
    m.customProgramCacheKey = () => klucz.call(m).replace('|krotki', '') + (krotkie.tak ? '|krotki' : '');   /* wersje terenu biorą klucz od terenu, stąd replace */
  }
  /* woła się tuż po narysowaniu sceny, bo shader zależy też od tego, dokąd się rysuje */
  function budujKrotkie(R, scena, kamera) {
    const K = krotkie; if (kamera !== gra.kamera || scena.overrideMaterial || document.readyState !== 'complete' || !pelne()) return;
    if (!K.od) K.od = performance.now(); if (performance.now() - K.od < 400) return;
    /* w menu i pauzie szybko, na postoju wolniej, w ruchu bardzo wolno; sama zamiana trwa ułamek sekundy, więc za pierwszym razem czeka na menu, pauzę albo postój */
    const stoi = K.znane || !gra.gramy || gra.stan.predkosc < 1; if (K.tak) { if (stoi && K.doZmiany.length) { K.doZmiany.pop().needsUpdate = true; if (!K.doZmiany.length) K.znane = true; } return; }
    if (K.licznik++ % (!gra.gramy ? 2 : stoi && !K.znane ? 12 : 45)) return;
    if (!K.kolejka.length) {
      scena.traverse(o => { if (!o.isMesh || !L.cienie?.oplecione.has(o.material) || !R.properties.get(o.material).currentProgram) return; const k = [o.material.uuid, !!o.isInstancedMesh, o.receiveShadow].join(); if (!K.zrobione.has(k)) { K.zrobione.set(k, o.material); K.kolejka.push(o); } });
      if (!K.kolejka.length) { if (stoi && R.info.programs.every(p => p.isReady())) { K.tak = true; K.doZmiany = [...K.objete]; } return; }
    }
    const o = K.kolejka.pop(), m = o.material; objmij(m); K.tak = true; m.needsUpdate = true; R.compile(o, kamera, scena); K.tak = false; m.needsUpdate = true; R.compile(o, kamera, scena);
  }
  function wybierzKrotkie() { const K = krotkie; if (K.tak && !pelne()) { K.tak = false; K.doZmiany = []; for (const m of K.objete) m.needsUpdate = true; } }
  const E = L.efekty = {
    lista, krotkie,
    dodaj(id, efekt) { const p = lista.find(p => p.id === id); if (!p) throw new Error('Nieznany efekt: ' + id); p.efekt = efekt; p.chce = zapis[id] ?? true; ustal(); rysuj(); },
    przelacz(id, ma) { const p = lista.find(p => p.id === id); p.chce = ma; zapis[id] = ma; try { localStorage.setItem(KLUCZ, JSON.stringify(zapis)); } catch { /* tryb prywatny */ } ustal(); rysuj(); },
    get przed() { return przed; },
    porownaj() { if (!lista.some(p => p.efekt)) return; przed = !przed; ustal(); rysuj(); },
    panel() { const t = $('efekty-tresc'); t.hidden = !t.hidden; koniecListy.style.height = 0; $('efekty-tytul').setAttribute('aria-expanded', String(!t.hidden)); },
    podlacz(g) { gra = g; g.scena.onAfterRender = budujKrotkie; ustal(); rysuj(); },
    klatka(dt) { for (const p of lista) if (p.dziala && p.efekt.klatka) p.efekt.klatka(gra, dt); L.powierzchnie?.teren?.(); },
  };
  $('efekty-tytul').onclick = e => { E.panel(); e.currentTarget.blur(); };
  $('porownaj').onclick = e => { E.porownaj(); e.currentTarget.blur(); };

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
