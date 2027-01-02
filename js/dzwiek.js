/* DŹWIĘK: silnik z prawdziwych nagrań i krótkie dźwięki liczone w przeglądarce.
   Nagrania (Freesound, wszystkie CC0; autorzy: modele/AUTORZY-MODELI.txt) leżą w modele/dzwiek.js jako MP3: F-22 na wolnych obrotach,
   F-4 na pełnym ciągu i z dopalaczem, test silnika na stanowisku, zapłon dopalacza, szum powietrza w kabinie.
   Kolejność: w menu, w tle, powstają gotowe próbki (przygotuj), a po kliknięciu startu rusza AudioContext i cały tor (zbudujTor).
   Tor tylko czyta stan gry, najwyżej 30 razy na sekundę. Bez dźwięku w przeglądarce gra działa dalej, po cichu. */
(function () {
  const L = globalThis.LOT, gra = L.gra, T = L.teren, $ = id => document.getElementById(id), SR = 48000, Offline = globalThis.OfflineAudioContext, Audio = globalThis.AudioContext;
  const plynnie = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, W2 = 2 * Math.PI;

  /* ---------- próbki, raz, w menu ---------- */
  async function przygotuj(dane) {
    const ctx = new Offline(1, 1, SR), sr = SR; let ziarno = 20261230;
    const los = () => { ziarno = (Math.imul(ziarno, 1664525) + 1013904223) | 0; return ziarno / 2147483648; };
    const oddech = () => new Promise(r => setTimeout(r));   /* między liczeniem menu ma czas się narysować */
    const zBase64 = t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; };
    const bufor = (...k) => { const b = ctx.createBuffer(k.length, k[0].length, sr); k.forEach((x, i) => b.getChannelData(i).set(x)); return b; };
    /* pętla bez szwu: końcówka przechodzi płynnie w początek */
    function petla(x, m) { const n = x.length - m, b = ctx.createBuffer(1, n, sr), y = b.getChannelData(0); y.set(x.subarray(0, n)); for (let i = 0; i < m; i++) { const a = i / m * Math.PI / 2; y[i] = x[i] * Math.sin(a) + x[n + i] * Math.cos(a); } return b; }
    const B = {};
    /* MP3 dokłada na końcach do 0,05 s ciszy, każda przeglądarka trochę inaczej, więc z obu stron odpada 0,06 s */
    await Promise.all(Object.entries(dane).map(async ([n, t]) => {
      const a = await ctx.decodeAudioData(zBase64(t)), x = a.getChannelData(0), k = Math.round(.06 * sr);
      if (n !== 'zaplon') { B[n] = petla(x.subarray(k, x.length - k), Math.round(.7 * sr)); return; }
      let i = 0; while (i < k && Math.abs(x[i]) < .002) i++; B[n] = bufor(x.subarray(i));
    }));
    /* szum i trzask dopalacza są liczone */
    const gotowy = (sek, gen) => { const n = Math.round(sek * sr), m = Math.round(.4 * sr), x = gen(n + m); let e = 0; for (const v of x) e += v * v; const q = .13 / Math.sqrt(e / x.length); for (let i = 0; i < x.length; i++) x[i] *= q; return petla(x, m); };
    B.szum = gotowy(4.7, n => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = los(); return x; }); await oddech();
    B.trzask = gotowy(6.3, n => { const x = new Float32Array(n), kd = 1 - Math.exp(-2 * Math.PI * 1500 / sr), kg = 1 - Math.exp(-2 * Math.PI * 260 / sr), kf = 1 - Math.exp(-2 * Math.PI * 7 / sr), nf = Math.sqrt(3 * (2 - kf) / kf); let a = 0, b = 0, d = 0, f = 0, s = 0; for (let i = 0; i < n; i++) { f += (los() - f) * kf; a += (los() - a) * kd; b += (a - b) * kg; const v = (a - b) * 5.2 * Math.exp(f * nf * .4), u = v > 1.25 ? Math.pow(v - 1.25, 1.35) : 0; d += (u - d) * .34; x[i] = d; s += d; } s /= n; for (let i = 0; i < n; i++) x[i] -= s; return x; }); await oddech();

    /* --- krótkie dźwięki --- */
    const k1 = hz => 1 - Math.exp(-W2 * hz / sr), nowy = sek => new Float32Array(Math.round(sek * sr)), szczyt = (p, ...k) => { let m = 0; for (const x of k) for (const v of x) m = Math.max(m, Math.abs(v)); for (const x of k) for (let i = 0; i < x.length; i++) x[i] *= p / m; return k; };
    /* uderzenie w metal: kilka szybko gasnących tonów i krótki szum */
    function metal(x, od, sila, tony, szum = .5) { const a = Math.round(od * sr); for (const [hz, gas, g] of tony) { const n = Math.min(x.length - a, Math.round(gas * 7 * sr)), f = W2 * hz / sr; for (let i = 0; i < n; i++) x[a + i] += sila * g * Math.sin(i * f) * Math.exp(-i / sr / gas); } const k = k1(1100), n = Math.min(x.length - a, Math.round(.09 * sr)); let s = 0; for (let i = 0; i < n; i++) { s += (los() - s) * k; x[a + i] += sila * szum * 3 * s * Math.exp(-i / sr / .012); } }
    /* pompa hydrauliczna: szum przepływu i niski warkot tłoczków */
    B.hydraulika = gotowy(3.1, n => { const x = new Float32Array(n), kd = k1(1900), kg = k1(380), kf = k1(3); let a = 0, b = 0, f = 0, faza = 0; for (let i = 0; i < n; i++) { f += (los() - f) * kf; a += (los() - a) * kd; b += (a - b) * kg; faza += W2 * 176 * (1 + f * .9) / sr; let w = 0; for (let k = 1; k < 8; k++) w += Math.sin(faza * k + k * k) / k ** 1.1; x[i] = (a - b) * 1.5 + w * .11 * (1 + .3 * Math.sin(faza / 16)); } return x; }); await oddech();
    { const x = nowy(.6), t = [[74, .085, 1], [131, .07, .7], [296, .04, .4], [463, .03, .28], [822, .016, .16]]; metal(x, 0, 1, t); metal(x, .075, .55, t); szczyt(.9, x); B.stuk = bufor(x); }
    /* opony: dwa koła, każde krótko piszczy, gdy guma łapie obroty */
    { const x = nowy(.6); for (const [od, wys, g] of [[0, 1, 1], [.052, 1.09, .8]]) { let y1 = 0, y2 = 0, z1 = 0, z2 = 0, f = 0; const a = Math.round(od * sr), kf = k1(70); for (let i = 0; i < x.length - a; i++) { const t = i / sr, e = Math.min(1, t / .006) * Math.exp(-t / .085), hz = wys * (690 + 520 * Math.exp(-t / .07)), v = los(), r1 = .988, r2 = .982; f += (los() - f) * kf; const y = v + 2 * r1 * Math.cos(W2 * hz / sr) * y1 - r1 * r1 * y2; y2 = y1; y1 = y; const z = v + 2 * r2 * Math.cos(W2 * hz * 2.13 / sr) * z1 - r2 * r2 * z2; z2 = z1; z1 = z; x[a + i] += g * e * (y * .02 + z * .016) * (1 + 6 * f); } } szczyt(.9, x); B.opony = bufor(x); }
    /* głuche uderzenie: ugina się podwozie i cały płatowiec */
    { const x = nowy(1); let s = 0, faza = 0; const k = k1(210); for (let i = 0; i < x.length; i++) { const t = i / sr; faza += W2 * (41 + 34 * Math.exp(-t / .05)) / sr; s += (los() - s) * k; x[i] = Math.min(1, t / .003) * (Math.sin(faza) * Math.exp(-t / .13) + s * 4.5 * Math.exp(-t / .09)) * Math.min(1, (1 - t) / .1); } metal(x, .11, .22, [[118, .06, 1], [274, .04, .5], [510, .02, .25]], .4); szczyt(.9, x); B.uderzenie = bufor(x); } await oddech();
    /* ostrzeżenie przed przeciągnięciem: cztery równe sygnały na pętlę, miękkie brzegi */
    { const x = nowy(1.04); for (let i = 0; i < x.length; i++) { const t = i / sr % .26, e = plynnie(0, .01, t) * (1 - plynnie(.14, .155, t)), f = W2 * 510 * t; x[i] = e * (Math.sin(f) + .3 * Math.sin(2 * f) + .22 * Math.sin(3 * f)); } szczyt(.5, x); B.alarm = bufor(x); }
    /* rozbicie: huk, sypiące się blachy i pogłos doliny, razem 6 s */
    { const GRZMOT = .24; const s0 = nowy(6), n = s0.length; let s = 0, faza = 0, kf = 0; for (let i = 0; i < 2.5 * sr; i++) { const t = i / sr; if (!(i & 63)) kf = k1(140 + 6500 * Math.exp(-t / .09)); s += (los() - s) * kf; faza += W2 * (30 + 46 * Math.exp(-t / .12)) / sr; s0[i] = Math.tanh(Math.min(1, t / .002) * (s * (2.4 * Math.exp(-t / .07) + 1.7 * Math.exp(-t / .42)) + 1.1 * Math.sin(faza) * Math.exp(-t / .38)) * 1.6); }
      await oddech();
      for (let i = 0; i < 64; i++) { const u = (los() + 1) / 2, od = .06 + 2.9 * u ** 1.6, hz = 260 * 2 ** (1.6 * (los() + 1)); metal(s0, od, .42 * Math.exp(-od / .85) * (.5 + .5 * (los() + 1) / 2), [[hz, .035, 1], [hz * 1.71, .022, .6], [hz * 2.9, .012, .35]], .9); }
      await oddech();
      const poglos = dl => { const y = new Float32Array(n); for (const d of dl) { const D = Math.round(d * sr), g = 10 ** (-3 * d / 5), l = new Float32Array(D); let p = 0; const k = k1(2600); for (let i = 0; i < n; i++) { const j = i % D, v = l[j]; p += (v - p) * k; l[j] = s0[i] + p * g; y[i] += v / dl.length; } } for (let i = 0; i < n; i++) { const t = i / sr; y[i] = (s0[i] * .8 + y[i] * 2.2) * (t > 4.5 ? 1 - plynnie(4.5, 5.98, t) : 1); } return y; };
      /* przeciągły grzmot w środku pasma, żeby rozbicie było słychać także na głośnikach laptopa; obwiednia w dB, [sekunda, poziom] */
      const OBW = [[0, -14], [.08, 0], [.4, 0], [.55, -3.5], [.8, -5.5], [1.5, -11], [2, -16.5], [3, -24], [4.2, -34], [6, -60]];
      const grzmot = y => {
        const kg = k1(150), kd = k1(1000), kf = k1(9), x = new Float32Array(n); let a = 0, b = 0, d = 0, f = 0, e = 0, j = 0;
        for (let i = 0; i < n; i++) { f += (los() - f) * kf; a += (los() - a) * kd; d += (a - d) * kd; b += (d - b) * kg; const v = x[i] = (d - b) * Math.exp(f * 14); e += v * v; } e = Math.sqrt(e / n);
        for (let i = 0; i < n; i++) { const t = i / sr; while (t > OBW[j + 1][0]) j++; const [t0, d0] = OBW[j], [t1, d1] = OBW[j + 1]; y[i] += GRZMOT * Math.tanh(.7 * x[i] / e) / .6 * 10 ** ((d0 + (d1 - d0) * (t - t0) / (t1 - t0)) / 20) * (t > 4.5 ? 1 - plynnie(4.5, 5.98, t) : 1); }
      };
      const l = poglos([.0531, .0677, .0793, .0971, .1237, .1511]); await oddech(); const p = poglos([.0563, .0641, .0829, .0937, .1291, .1459]); await oddech(); szczyt(1, l, p); grzmot(l); await oddech(); grzmot(p); B.huk = bufor(l, p); }
    /* koła na trawie: głuchy łomot i szur trawy */
    { const x = nowy(.8), kg = k1(220), kd = k1(1100), kn = k1(420), kf = k1(28); let a = 0, b = 0, c = 0, f = 0, n1 = 0, n2 = 0; for (let i = 0; i < x.length; i++) { const t = i / sr; f += (los() - f) * kf; const v = los(); a += (v - a) * kd; c += (a - c) * kd; b += (c - b) * kg; n1 += (los() - n1) * kn; n2 += (n1 - n2) * kn; x[i] = Math.min(1, t / .004) * (n2 * 3.2 * (Math.exp(-t / .05) + .6 * (t > .09 ? Math.exp(-(t - .09) / .06) : 0)) + (c - b) * 2.2 * Math.exp(f * 9) * Math.min(1, t / .03) * Math.exp(-t / .2)) * Math.min(1, (.8 - t) / .15); } szczyt(.9, x); B.trawa = bufor(x); }
    return B;
  }

  /* ---------- tor dźwięku; ten sam w grze i w pomiarach ---------- */
  /* poziomy krótkich dźwięków: [zza samolotu, z kokpitu]; podwozie i klapy w kokpicie są podane względem tego, co tam słychać z silnika (szumKabiny) */
  const POZIOM = { podwozie: [.57, 1.18], stuk: [.35, 1.6], klapy: [.26, 1.1], stukKlap: [.08, .87], opony: [.5, .35], trawa: [.53, .42], uderzenie: [1, 1], alarm: [.5, .5], huk: [1.9, 1.9] };
  /* głośność silnika i powietrza w kokpicie według ucha, 1 = ciąg 45% przy 600 km/h; dopasowana do pomiarów toru */
  const szumKabiny = (n, v) => { const q = Math.min(2, (v / 1000) ** 2), d = Math.max(0, Math.min(1, (n - .75) / .25)); return Math.sqrt((24.5 * (.3 + .42 * q) ** 2 + 2.1 * plynnie(.1, .85, n) + 3.8 * d) / 5.9); };
  const KADLUB = 1500, NA_ZEWNATRZ = 4000;   /* do tylu Hz przechodzi szum hydrauliki: przez kadłub do kokpitu i zza samolotu */
  function zbudujTor(ctx, wyjscie, B) {
    const wzm = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filtr = (typ, hz, q = .5, db = 0) => { const f = ctx.createBiquadFilter(); f.type = typ; f.frequency.value = hz; f.Q.value = q; f.gain.value = db; return f; };
    const strona = p => { const s = ctx.createStereoPanner(); s.pan.value = p; return s; };
    const opoznienie = (s, max = 1) => { const d = ctx.createDelay(max); d.delayTime.value = s; return d; };
    const krzywa = d => { const w = ctx.createWaveShaper(), k = new Float32Array(2049); for (let i = 0; i < 2049; i++) k[i] = Math.tanh((i / 1024 - 1) * d) / Math.tanh(d); w.curve = k; return w; };
    const lacz = (...w) => { for (let i = 1; i < w.length; i++) w[i - 1].connect(w[i]); return w.at(-1); };
    /* każda warstwa gra dwa razy z innego miejsca nagrania, po lewej i po prawej: jest szeroko i nie słychać powtórek */
    function warstwa(b, szer, ...dalej) {
      const we = wzm(1), z = [[-szer, 0, .996], [szer, .47, 1.004]].map(([p, od, r]) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(0, od * b.duration); lacz(s, strona(p), we); return { s, r }; }), g = wzm(0);
      lacz(we, ...dalej, g); return { g, obroty(v, t) { for (const { s, r } of z) s.playbackRate.setTargetAtTime(v * r, t, .12); } };
    }

    const suma = wzm(1), tylkoSilnik = wzm(1), razem = wzm(1), glosnosc = wzm(0), basy = filtr('lowshelf', 150), gory = filtr('highshelf', 2600), silnik = wzm(1), sciana = filtr('lowpass', 15000, .3), gSciana = wzm(1), sucho = wzm(1);
    lacz(silnik, filtr('highpass', 42, .7), filtr('peaking', 390, .6, 3.5), basy, gory, sciana, gSciana, sucho, suma, tylkoSilnik, razem, wzm(.5), krzywa(2.2), glosnosc, wyjscie);   /* zapas, żeby szczyty zaokrąglały się łagodnie; krótkie dźwięki wchodzą w „razem”, więc suma nigdy nie przekracza 1 */
    /* odbicie od ziemi: ten sam ryk dochodzi drugi raz, chwilę później; im niżej lecimy, tym mocniej */
    const dZiemia = opoznienie(.002, .6), gZiemia = wzm(0); lacz(gSciana, dZiemia, filtr('lowpass', 1500, .3), gZiemia, suma);
    /* pogłos doliny, słyszalny głównie przy ziemi i przy zapłonie dopalacza */
    const gEcho = wzm(0), e1 = opoznienie(.137), e2 = opoznienie(.211), z1 = wzm(.42), z2 = wzm(.38), fE = filtr('lowpass', 850, .3), eL = strona(-.7), eP = strona(.7);
    lacz(gSciana, fE, gEcho); gEcho.connect(e1); gEcho.connect(e2); lacz(e1, z1, e2); lacz(e2, z2, e1); lacz(e1, eL, suma); lacz(e2, eP, suma);

    const W = {
      jalowy: warstwa(B.jalowy, .55), ciag: warstwa(B.ciag, .5), ryk: warstwa(B.ryk, .4), dopalacz: warstwa(B.dopalacz, .45),
      grzmot: warstwa(B.grzmot, .3, krzywa(2.4), filtr('lowpass', 1100, .3)),   /* lekki przester dodaje tony, które słychać też na małych głośnikach */
      trzask: warstwa(B.trzask, .25, filtr('highpass', 180), filtr('lowpass', 3400, .4)), syk: warstwa(B.szum, .8, filtr('highpass', 1800, .4), filtr('lowpass', 9000, .3)),
    };
    for (const w of Object.values(W)) w.g.connect(silnik);
    const wiatr = warstwa(B.szum, .8, filtr('bandpass', 850, .45)), kabina = warstwa(B.kabina, .6); wiatr.g.connect(suma); kabina.g.connect(suma);

    /* dźwięki jednorazowe: węzły znikają, gdy wybrzmią, a „od nowa” ucisza je od razu */
    const grane = new Set();
    function zagraj(t, b, moc, cel, { od = 0, koniec = 0, filtry = [], obwiednia } = {}) {
      const s = ctx.createBufferSource(), g = wzm(moc), stop = wzm(1), w = [s, ...filtry, g, stop, cel]; s.buffer = b; lacz(...w); obwiednia?.(g.gain); s.start(t, od); if (koniec) s.stop(t + koniec);
      const x = { cisza(t) { stop.gain.setTargetAtTime(0, t, .012); s.stop(t + .08); } }; grane.add(x); s.onended = () => { grane.delete(x); for (const q of w.slice(0, -1)) q.disconnect(); };
    }

    const smak = { bas: .5, trzask: .5, swist: .5 }; let bylDopalacz = false, ostatniZaplon = -9;
    function zaplon(t) {
      zagraj(t, B.zaplon, .66, silnik);
      zagraj(t, B.grzmot, 0, silnik, { od: .8, koniec: 2, filtry: [filtr('lowpass', 160, .8)], obwiednia(g) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(.62, t + .06); g.setTargetAtTime(0, t + .1, .28); } });
    }
    /* wolne, nieregularne falowanie, bo prawdziwy ryk nigdy nie stoi w miejscu */
    const fale = t => .5 * Math.sin(t * 1.9 + 1.3 * Math.sin(t * .37)) + .3 * Math.sin(t * 4.7 + 2 * Math.sin(t * .83)) + .2 * Math.sin(t * 9.1 + Math.sin(t * 2.3));

    /* silnik 0-1 (z bezwładnością, jak w grze), predkosc km/h, wysokosc m nad ziemią, kokpit tak/nie */
    /* na pasie trzask dopalacza chowa się w odbiciach od ziemi; w powietrzu zostałby sam i bulgotał,
       więc po oderwaniu (lot: 0 na ziemi, 1 od 9 m) prawie znika, a jego miejsce zajmuje równy ryk */
    function ustaw({ silnik: n, predkosc: v, wysokosc: h, kokpit: k }, t) {
      const d = Math.max(0, Math.min(1, (n - .75) / .25)), q = Math.min(2, (v / 1000) ** 2), lot = plynnie(2.5, 9, h), z = 1 + .07 * fale(t) * (.4 + .6 * n), na = (p, w, c = .07) => p.setTargetAtTime(w, t, c);
      na(W.jalowy.g.gain, (.33 - .17 * plynnie(.2, .9, n)) * (.45 + 1.1 * smak.swist)); W.jalowy.obroty(1 + .38 * n, t);
      na(W.ciag.g.gain, (.92 * plynnie(.04, .7, n) - .4 * d * (1 - .9 * lot)) * z); W.ciag.obroty(.8 + .3 * n, t);
      na(W.ryk.g.gain, (.32 * plynnie(.35, .85, n) + .2 * d + .2 * d * lot) * z); W.ryk.obroty(.86 + .2 * n, t);
      na(W.dopalacz.g.gain, (.1 * plynnie(.5, .9, n) + .5 * d * (1 - .3 * lot)) * z); W.dopalacz.obroty(.92 + .16 * n, t);
      na(W.grzmot.g.gain, (.1 * plynnie(.3, .8, n) + .2 * d + .16 * d * lot) * z * (.4 + 1.2 * smak.bas)); W.grzmot.obroty(.9 + .22 * n, t);
      na(W.trzask.g.gain, .95 * d ** .8 * z * smak.trzask * 2 * (1 - .92 * lot)); na(W.syk.g.gain, (.02 + .1 * n + .1 * d + .06 * d * lot) * (.4 + 1.2 * smak.swist));
      na(basy.gain, (smak.bas - .5) * 16); na(gory.gain, (smak.swist - .5) * 10);
      const D = 17, droga = Math.sqrt(D * D + 4 * h * h) - D, blisko = 1 / (1 + droga / D);
      na(dZiemia.delayTime, Math.min(.55, (.0006 + droga / 343) * (1 + .22 * fale(t * .7 + 5))), .12); na(gZiemia.gain, h > 260 ? 0 : .36 * blisko * (k ? .4 : 1), .12); na(sucho.gain, 1 - .1 * blisko, .12); na(gEcho.gain, .3 * Math.max(0, 1 - h / 400), .15);
      na(wiatr.g.gain, (k ? .1 : .2) * q); na(kabina.g.gain, k ? .3 + .42 * q : 0, .05); na(sciana.frequency, k ? 520 : 15000, .05); na(gSciana.gain, k ? .6 : 1, .05);
      /* zapłon od tego samego progu, od którego widać płomień */
      if (d > .01 && !bylDopalacz) { bylDopalacz = true; if (t - ostatniZaplon > 1) { ostatniZaplon = t; zaplon(t); } } else if (d === 0) bylDopalacz = false;
    }

    /* --- podwozie, klapy, alarm: pętle stale gotowe, słychać je tylko, gdy coś się dzieje --- */
    function ciagly(b, r, ...dalej) { const s = ctx.createBufferSource(), g = wzm(0); s.buffer = b; s.loop = true; s.playbackRate.value = r; lacz(s, ...dalej, g, razem); s.start(0); let bylo = 0; return (moc, t, rob = r, c = .05) => { if (moc === bylo) return; bylo = moc; g.gain.setTargetAtTime(moc, t, moc ? c : .035); s.playbackRate.setTargetAtTime(moc ? rob : r * .72, t, moc ? .12 : .06); }; }
    const fP = filtr('lowpass', NA_ZEWNATRZ, -3), fK = filtr('lowpass', NA_ZEWNATRZ, -3), podwozie = ciagly(B.hydraulika, 1, fP), klapy = ciagly(B.hydraulika, 1.45, fK), alarm = ciagly(B.alarm, 1);
    let stan = null, ruchP = false, ruchK = false, kadlub = null, dotkniecie = null, alarmDo = -9, koniecHuku = -9;
    const plonie = s => s.silnik > .7525;   /* dopalacz już się pali, więc nie ma czego zapalać */
    function odNowa(s, t) {
      for (const x of grane) x.cisza(t); stan = s; ruchP = ruchK = false; bylDopalacz = plonie(s); dotkniecie = s.przyziemienie; alarmDo = koniecHuku = ostatniZaplon = -9;
      tylkoSilnik.gain.cancelScheduledValues(t); tylkoSilnik.gain.setTargetAtTime(1, t, .06);
    }
    function krok(s, kokpit, t) {
      const nowy = s !== stan; if (nowy) odNowa(s, t); const k = kokpit ? 1 : 0, P = n => POZIOM[n][k];
      if (s.rozbity) {
        if (koniecHuku < 0) { koniecHuku = t + B.huk.duration; for (const x of grane) x.cisza(t); podwozie(0, t); klapy(0, t); alarm(0, t); tylkoSilnik.gain.setTargetAtTime(0, t, .012); zagraj(t, B.huk, P('huk'), razem); }
        return;
      }
      ustaw({ silnik: s.silnik, predkosc: s.predkosc * 3.6, wysokosc: Math.max(0, s.p.y - Math.max(T.WODA, T.wysokosc(s.p.x, s.p.z))), kokpit }, t);
      const rP = Math.abs(s.podwozieCel - s.podwozie) > 1e-6, rK = Math.abs(s.klapyCel - s.klapy) > 1e-6;
      if (k !== kadlub) { kadlub = k; for (const f of [fP, fK]) f.frequency.setTargetAtTime(k ? KADLUB : NA_ZEWNATRZ, t, .05); }
      const M = k ? szumKabiny(s.silnik, s.predkosc * 3.6) : 1, stuk = n => zagraj(t, B.stuk, P(n) * M, razem, { filtry: k ? [filtr('highpass', 220, -3), filtr('lowpass', KADLUB, -3)] : [] });
      podwozie(rP ? P('podwozie') * M : 0, t); klapy(rK ? P('klapy') * M : 0, t);
      if (ruchP && !rP) stuk('stuk'); if (ruchK && !rK) stuk('stukKlap'); ruchP = rP; ruchK = rK;
      /* przyziemienie zapisuje fizyka: tylko po co najmniej 2 s lotu, więc podskoki i początek gry się nie liczą */
      if (s.przyziemienie !== dotkniecie) { dotkniecie = s.przyziemienie; if (dotkniecie) { const m = Math.max(.15, Math.min(1, dotkniecie.pion / 5)); zagraj(t, B.uderzenie, P('uderzenie') * (.25 + .75 * m), razem); const n = dotkniecie.pas ? 'opony' : 'trawa'; zagraj(t, B[n], P(n) * (.4 + .6 * m), razem); } }
      if (s.przeciagniecie) alarmDo = t + .6; alarm(t < alarmDo ? P('alarm') : 0, t, 1, .008);
    }
    /* po ciszy (wyciszenie, ukryta karta) nie nadrabia dźwięków, które w tym czasie minęły */
    const dogon = s => { if (s !== stan) return; ruchP = ruchK = false; dotkniecie = s.przyziemienie; bylDopalacz = plonie(s); };
    return { krok, dogon, glosnosc, grane, tylkoSilnik, dzwieczy: t => t < koniecHuku };
  }

  /* ---------- ustawienia i panel ---------- */
  const KLUCZ = 'symulator-lotu-dzwiek', pole = $('dzwiek-wl'), suwak = $('dzwiek-glos'), opis = $('dzwiek-opis'), napis = $('dzwiek-napis');
  let wl = true, glos = 60; try { const z = JSON.parse(localStorage.getItem(KLUCZ)) || {}; if (typeof z.wl === 'boolean') wl = z.wl; if (z.glos >= 0 && z.glos <= 100) glos = Math.round(z.glos); } catch { /* brak zapisu */ }
  const zapisz = () => { try { localStorage.setItem(KLUCZ, JSON.stringify({ wl, glos })); } catch { /* tryb prywatny */ } };
  const moc = () => .94 * (glos / 100) ** 1.442;   /* 60% brzmi tak głośno jak w zaakceptowanej próbce, a przy 100% zostaje zapas do przesteru */
  function pokaz() { pole.checked = wl; suwak.value = glos; opis.textContent = glos + '%'; }
  let zegarNapisu = 0; function powiedz(t) { napis.textContent = t; napis.hidden = false; clearTimeout(zegarNapisu); zegarNapisu = setTimeout(() => { napis.hidden = true; }, 1600); }

  let probki = null, ctx = null, tor = null, brama = null, gra1 = false, zegar = 0, od = 1, zepsuty = !Offline || !Audio;
  function brak(e) { zepsuty = true; probki = tor = null; ctx?.close().catch(() => {}); ctx = null; pole.checked = false; pole.disabled = suwak.disabled = true; opis.textContent = 'niedostępny'; if (e) console.info('Gra działa bez dźwięku:', e.message || e); }

  /* tylko po kliknięciu albo klawiszu, inaczej przeglądarka zablokuje dźwięk */
  function obudz() {
    if (zepsuty || !wl) return;
    try {
      if (!ctx) { ctx = new Audio({ sampleRate: SR, latencyHint: 'balanced' }); brama = ctx.createGain(); brama.gain.value = 0; brama.connect(ctx.destination); }
      if (gra1 && ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!tor && probki) { tor = zbudujTor(ctx, brama, probki); tor.glosnosc.gain.value = moc(); }
    } catch (e) { brak(e); }
  }
  /* cisza w 0,15 s i wstrzymany silnik audio; powrót równie płynny, od tego samego miejsca */
  function przepusc(tak) {
    if (tak === gra1 || !ctx) return; gra1 = tak; clearTimeout(zegar); const c = ctx, t = c.currentTime, g = brama.gain;
    if (tak) tor.dogon(gra.stan);
    if (tak) c.resume().then(() => { if (!gra1 || c !== ctx) return; const t = c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1, t, .05); }).catch(() => {});
    else { g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .025); zegar = setTimeout(() => { if (!gra1 && c === ctx) c.suspend().catch(() => {}); }, 170); }
  }
  function ustal() {
    const s = gra.stan, pauza = !gra.gramy && !(s.rozbity && $('b-wroc').hidden);
    const slychac = !!tor && wl && !document.hidden && !pauza && (!s.rozbity || huczalo !== s || tor.dzwieczy(ctx.currentTime)); przepusc(slychac); return slychac;
  }
  let huczalo = null;   /* lot, którego rozbicie już zagrało: potem silnik audio może odpocząć */
  function klatka(dt) {
    if ((od += dt) < 1 / 30) return; od = 0; if (zepsuty) return;
    if (ctx && !tor && probki) obudz();   /* kliknięcie było szybsze niż przygotowanie próbek */
    const s = gra.stan; if (!ustal() || ctx.state !== 'running') { if (s.rozbity) huczalo = s; return; }
    try { tor.krok(s, gra.kokpit, ctx.currentTime); huczalo = s.rozbity ? s : null; } catch (e) { brak(e); }
  }
  function przelacz(tak) { if (zepsuty) return; wl = tak; pokaz(); zapisz(); if (tak && gra.gramy) obudz(); if (tor) ustal(); }

  pokaz(); if (zepsuty) brak();
  pole.onchange = () => { przelacz(pole.checked); pole.blur(); };
  suwak.oninput = () => { glos = +suwak.value; opis.textContent = glos + '%'; if (tor) tor.glosnosc.gain.setTargetAtTime(moc(), ctx.currentTime, .03); };
  suwak.onchange = () => { zapisz(); suwak.blur(); };
  /* przeglądarka buduje AudioContext około 0,1 s; robi to już przy naciśnięciu przycisku, gdy stoi jeszcze menu, więc sam start się nie zacina */
  /* każdy przycisk z menu, także dodany później */
  for (const b of document.querySelectorAll('#ekran .przyciski button')) { b.addEventListener('pointerdown', e => { if (e.button || e.pointerType !== 'mouse' || b.disabled) return; obudz(); setTimeout(() => { if (ctx && !gra1) ctx.suspend().catch(() => {}); }, 1000); }); b.addEventListener('click', obudz); }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || !$('autorzy').hidden) return;
    if (e.code === 'KeyM' && !zepsuty) { przelacz(!wl); powiedz(wl ? 'Dźwięk włączony' : 'Dźwięk wyłączony'); } else if (gra.gramy && ctx?.state !== 'running') obudz();
  });
  document.addEventListener('visibilitychange', () => { if (tor) ustal(); });

  /* ---------- wczytanie w tle ---------- */
  if (!zepsuty) new Promise((ok, zle) => {
    const v = globalThis.LOT_WERSJE?.dzwiek, s = document.createElement('script'); s.src = 'modele/dzwiek.js' + (v ? '?v=' + v : ''); s.onload = () => { s.remove(); ok(); }; s.onerror = () => zle(new Error('Brak pliku modele/dzwiek.js')); document.head.append(s);
  }).then(() => { const D = globalThis.LOT_MODELE.dzwiek; delete globalThis.LOT_MODELE.dzwiek; return przygotuj(D); }).then(B => { probki = B; }).catch(brak);

  L.dzwiek = { klatka, zbudujTor, POZIOM, get probki() { return probki; }, get ctx() { return ctx; }, get tor() { return tor; }, get brama() { return brama; }, get wl() { return wl; }, get glos() { return glos; }, moc };
})();
