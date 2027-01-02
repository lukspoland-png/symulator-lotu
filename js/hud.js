/* HUD: prędkość, wysokość, kurs, sztuczny horyzont i ostrzeżenia. */
(function () {
  const L = globalThis.LOT, el = {}, $ = id => el[id] || (el[id] = document.getElementById(id));
  const pisz = (id, t) => { const x = $(id); if (x.textContent !== t) x.textContent = t; };
  const c = $('horyzont').getContext('2d'), e = new THREE.Euler(), przod = new THREE.Vector3();
  const liczba = (x, n = 0) => x.toFixed(n).replace('.', ',');

  function horyzont(pochyl, przechyl, kokpit, pxNaStopien) {
    const W = 440, H = 340; c.clearRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2);
    c.strokeStyle = c.fillStyle = '#b9ffd0'; c.lineWidth = 2; c.shadowColor = '#000'; c.shadowBlur = 2; c.font = '12px Segoe UI,sans-serif'; c.textBaseline = 'middle';
    c.beginPath(); c.moveTo(-26, 0); c.lineTo(-9, 0); c.lineTo(0, 8); c.lineTo(9, 0); c.lineTo(26, 0); c.stroke();
    c.beginPath(); c.rect(-W / 2, -H / 2 + 14, W, H - 28); c.clip();
    c.rotate(-przechyl);
    for (let k = -90; k <= 90; k += 10) {
      const y = (pochyl - k) * pxNaStopien; if (Math.abs(y) > 190) continue;
      const d = k ? 45 : 130; c.beginPath(); c.setLineDash(k < 0 ? [7, 6] : []);
      c.moveTo(-d - 40, y); c.lineTo(-40, y); c.moveTo(40, y); c.lineTo(40 + d, y); c.stroke();
      if (k) { c.textAlign = 'left'; c.fillText(k, 48 + d, y); c.textAlign = 'right'; c.fillText(k, -48 - d, y); }
    }
    c.restore();
  }

  L.hud = {
    klatka(s, kokpit, pxNaStopien) {
      przod.set(0, 0, -1).applyQuaternion(s.q); e.setFromQuaternion(s.q, 'YXZ');
      const kurs = Math.round((Math.atan2(przod.x, -przod.z) * 180 / Math.PI + 360) % 360) || 360;
      pisz('h-kurs', String(kurs).padStart(3, '0') + '°');
      pisz('h-pred', liczba(s.predkosc * 3.6)); pisz('h-wys', liczba(Math.max(-12, s.p.y - (s.naZiemi ? L.dane.kolaY : 0)) + 0));
      pisz('h-pion', (s.v.y > .5 ? '↑ ' : s.v.y < -.5 ? '↓ ' : '') + liczba(Math.abs(s.v.y)) + ' m/s');
      pisz('h-ciag', liczba(s.ciag * 100) + '%'); const w = Math.round(s.ciag * 100) + '%'; if ($('h-ciag-pasek').style.width !== w) $('h-ciag-pasek').style.width = w;
      pisz('h-podw', s.podwozie > .95 ? 'wysunięte' : s.podwozie < .05 ? 'schowane' : 'w ruchu…'); pisz('h-klapy', s.klapyCel + ' z 2'); pisz('h-ham', s.hamulec > .5 ? 'tak' : 'nie'); pisz('h-g', liczba(s.g, 1) + ' g');
      const pod = (x, z) => Math.max(L.teren.WODA, L.teren.wysokosc(x, z)), tu = pod(s.p.x, s.p.z), nad = s.p.y - tu;   /* nad wodą liczy się tafla, nie dno */
      let o = '';
      if (!s.rozbity && !s.naZiemi) {
        /* niski lot nad płaskim (miasto, dolina): łagodne zniżanie za 6 s to jeszcze nie alarm, chyba że teren przed nosem się podnosi */
        const przodem = Math.max(...[3, 6].map(t => { const h = pod(s.p.x + s.v.x * t, s.p.z + s.v.z * t); return t > 3 && s.podwozieCel < 1 && s.v.y > -8 && h - tu < 15 ? -1 : h - (s.p.y + s.v.y * t); }));
        if (s.przeciagniecie) o = 'PRZECIĄGNIĘCIE! Opuść nos i dodaj ciągu';
        else if (nad < 150 && s.v.y < -1 && s.podwozieCel < 1 && s.predkosc * 3.6 < 430) o = 'PODWOZIE!';
        else if (przodem > 0 && (nad > 90 && s.v.y < -12 || s.podwozieCel < 1)) o = 'ZIEMIA! W GÓRĘ!';
      }
      pisz('ostrzezenie', o); L.hud.alarm = o.replace(/!.*/, '');
      horyzont(e.x * 180 / Math.PI, -e.z, kokpit, pxNaStopien);
    },
    /* w kokpicie 3D liczby są na przyrządach; pasek na dole pojawia się dopiero, gdy głowa jest odwrócona */
    widok(przyrzady, odwrocona, s) {
      const h = $('hud').classList; h.toggle('przyrzady', przyrzady); h.toggle('odwrocona', odwrocona);
      if (przyrzady && odwrocona) pisz('pasek-glowy', `${liczba(s.predkosc * 3.6)} km/h   ·   ${$('h-wys').textContent} m   ·   kurs ${$('h-kurs').textContent}`);
    },
    podpowiedz(t) { pisz('podpowiedz', t); },
  };
})();
