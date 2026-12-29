/* TEREN: wysokości, pas i przeszkody. Czyste liczby, bez grafiki. Wszystko w metrach.
   Osie: x = wschód, y = góra, z = południe (czyli start na północ to -z). */
(function () {
  const L = globalThis.LOT = globalThis.LOT || {};
  const BOK = 48000, SEG = 384, KROK = BOK / SEG, N = SEG + 1;
  const WODA = -12;
  const PAS = { dl: 2800, szer: 45 };

  const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function los(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function szum(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = los(xi, yi), b = los(xi + 1, yi), c = los(xi, yi + 1), d = los(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function warstwy(x, y, ile) { let s = 0, w = .5, n = 0; for (let i = 0; i < ile; i++) { s += w * szum(x, y); n += w; x = x * 2 + 17.3; y = y * 2 + 9.1; w *= .5; } return s / n; }

  function ksztalt(x, z) {
    /* dolina wzdłuż osi pasa, góry po bokach, morze dookoła */
    const odPasa = Math.hypot(Math.max(0, Math.abs(x) - 900), Math.max(0, Math.abs(z) - 6000));
    const pagorki = gladko(300, 2600, odPasa), gory = gladko(2500, 9000, odPasa);
    const g = 1 - Math.abs(2 * warstwy(x / 5200 + 40, z / 5200 + 11, 5) - 1);
    let h = pagorki * (12 + 110 * warstwy(x / 1700 + 5, z / 1700 + 3, 3)) + gory * 1500 * g * g * g;
    const jezioro = Math.hypot(x + 4300, (z - 600) * .7) + 500 * (szum(x / 700, z / 700) - .5);
    h += (-34 - h) * (1 - gladko(900, 1700, jezioro));
    const brzeg = Math.hypot(x, z) + 3500 * (szum(x / 4000 + 8, z / 4000 + 2) - .5);
    return h + (-70 - h) * gladko(17000, 21000, brzeg);
  }

  const wys = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) wys[j * N + i] = ksztalt(i * KROK - BOK / 2, j * KROK - BOK / 2);

  /* dokładnie ta sama siatka trójkątów, którą widać na ekranie */
  function wysokosc(x, z) {
    const gx = (x + BOK / 2) / KROK, gz = (z + BOK / 2) / KROK, i = Math.floor(gx), j = Math.floor(gz);
    if (i < 0 || j < 0 || i >= SEG || j >= SEG) return -70;
    const u = gx - i, v = gz - j, a = wys[j * N + i], d = wys[j * N + i + 1], b = wys[(j + 1) * N + i], c = wys[(j + 1) * N + i + 1];
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  }

  /* budynki: środek x,z, szerokość (x), wysokość (y), głębokość (z) */
  const budynki = [
    { rodzaj: 'hangar', x: 330, z: -260, s: 60, w: 18, g: 50 },
    { rodzaj: 'hangar', x: 330, z: -180, s: 60, w: 18, g: 50 },
    { rodzaj: 'hangar', x: 330, z: -100, s: 60, w: 18, g: 50 },
    { rodzaj: 'terminal', x: 345, z: 130, s: 40, w: 14, g: 180 },
    { rodzaj: 'wieza', x: 330, z: 290, s: 12, w: 42, g: 12 },
  ];

  /* przeszkody o wymiarach gotowych modeli (od = dolna krawędź); terminal zostaje ten sam */
  const budynkiModeli = [
    ...budynki.filter(b => b.rodzaj === 'hangar').map(b => ({ ...b, s: 90, w: 16.5, g: 60 })),
    ...budynki.filter(b => b.rodzaj === 'terminal'),
    { rodzaj: 'wieza', x: 330, z: 290, s: 13, w: 62, g: 13 }, { rodzaj: 'wieza', x: 330, z: 290, s: 19, w: 81, g: 19, od: 58 },
  ];
  let przeszkody = budynki;
  const przeszkodyModeli = tak => { przeszkody = tak ? budynkiModeli : budynki; };

  const drzewa = [], KRATA = 100, mapa = new Map();
  for (let n = 0; drzewa.length < 5000 && n < 60000; n++) {
    const x = (los(n, 1) - .5) * 15000, z = (los(n, 2) - .5) * 17000;
    if (Math.abs(x) < 500 && Math.abs(z) < 6500) continue;
    if (warstwy(x / 900 + 70, z / 900 + 31, 2) < .52) continue;
    const y = wysokosc(x, z);
    if (y < -.5 || y > 700) continue;
    const t = { x, y, z, w: 12 + 12 * los(n, 3), o: los(n, 4) };
    drzewa.push(t);
    const k = Math.floor(x / KRATA) + ',' + Math.floor(z / KRATA);
    if (!mapa.has(k)) mapa.set(k, []);
    mapa.get(k).push(t);
  }

  /* zwraca nazwę przeszkody w punkcie albo null */
  function przeszkoda(x, y, z) {
    for (const b of przeszkody) if (y < b.w && y >= (b.od || 0) - .5 && Math.abs(x - b.x) < b.s / 2 && Math.abs(z - b.z) < b.g / 2) return 'budynek';
    if (y < 750) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) {
      const l = mapa.get((Math.floor(x / KRATA) + i) + ',' + (Math.floor(z / KRATA) + j));
      if (l) for (const t of l) if (y < t.y + t.w * .85 && Math.hypot(x - t.x, z - t.z) < t.w * .13) return 'drzewo';
    }
    return null;
  }
  const utwardzone = (x, z) => (Math.abs(x) < PAS.szer / 2 + 4 && Math.abs(z) < PAS.dl / 2 + 60)
    || (x > 0 && x < 300 && Math.abs(Math.abs(z) - 1300) < 14) || (Math.abs(x - 160) < 14 && Math.abs(z) < 1314)
    || (x > 170 && x < 325 && Math.abs(z) < 340);
  const naPasie = (x, z) => Math.abs(x) < PAS.szer / 2 + 3 && Math.abs(z) < PAS.dl / 2;

  L.teren = { BOK, SEG, KROK, N, WODA, PAS, wys, wysokosc, budynki, przeszkodyModeli, drzewa, przeszkoda, utwardzone, naPasie, szum, warstwy, los, gladko };
})();
