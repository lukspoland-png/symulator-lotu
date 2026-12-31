/* EFEKT „Płomień silników”: dopalacz zamiast dwóch trójkątów. Każdy płomień to niewidoczna skrzynka za dyszą, a shader idzie przez nią
   promieniem w 13 krokach i sumuje świecenie gazu. Dlatego płomień jest bryłą z każdej strony i nigdzie nie ma krawędzi.
   Przy dyszy przekrój jest prostokątem dyszy, dalej się zaokrągla i zwęża. Nie jest źródłem światła i nie rzuca cienia. */
(function () {
  const L = globalThis.LOT, gra = L.gra, KROKI = 13;
  const U = { dl: { value: 4 }, moc: { value: 0 }, czas: { value: 0 }, dzien: { value: 1 } };
  /* srodki: [x, y] dysz, a i b: połowa szerokości i wysokości dyszy, wylot i dno: z krawędzi dyszy i z wnętrza (oś z w tył) */
  function zrob({ srodki, a, b, wylot, dno }) {
    const bok = .62, pion = b > .3 ? .62 : .42, g = THREE.mergeGeometries(srodki.map(([x, y]) => {
      const q = new THREE.BoxGeometry(bok * 2, pion * 2, 1).translate(0, 0, .5), s = new Float32Array(q.attributes.position.count * 2); for (let i = 0; i < s.length; i += 2) { s[i] = x; s[i + 1] = y; }
      q.setAttribute('srodek', new THREE.BufferAttribute(s, 2)); return q;
    }));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, srodki[0][1], wylot + 2.5), 5);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { ...U, dysza: { value: new THREE.Vector4(a, b, wylot, dno) } },
      vertexShader: `attribute vec2 srodek; uniform float dl; uniform vec4 dysza; varying vec3 p; varying vec3 oko;
void main(){ p=vec3(position.xy,mix(dysza.w,dysza.z+dl,position.z)); oko=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-vec3(srodek,0.); gl_Position=projectionMatrix*modelViewMatrix*vec4(p+vec3(srodek,0.),1.); }`,
      fragmentShader: `uniform float dl,moc,czas,dzien; uniform vec4 dysza; varying vec3 p; varying vec3 oko;
void main(){
 vec3 d=normalize(p-oko), od=1./(d+vec3(1e-5)), k0=vec3(-${bok},-${pion},dysza.w), k1=vec3(${bok},${pion},dysza.z+dl);
 vec3 w=max((k0-p)*od,(k1-p)*od); float droga=max(min(w.x,min(w.y,w.z)),0.), krok=droga/${KROKI}.;
 /* wnętrze dyszy widać tylko przez jej wylot */
 float wlot=0.; if(d.z<-.01){ vec2 q=abs(oko.xy+d.xy*(dysza.z-oko.z)/d.z)/dysza.xy; wlot=1.-smoothstep(.85,1.1,max(q.x,q.y)); }
 /* promień, który mija oś płomienia z daleka, nie ma czego sumować */
 if(abs(oko.x*d.y-oko.y*d.x)>length(d.xy*vec2(dysza.y,dysza.x))*2.2) discard;
 vec3 E=vec3(0.);
 for(int i=0;i<${KROKI};i++){
  vec3 x=p+d*krok*(float(i)+.5); float z=x.z-dysza.z, t=max(z,0.)/dl, sm=smoothstep(0.,.45,t);
  float fala=t*(1.-t)*.10; x.x+=fala*sin(z*3.1-czas*23.); x.y+=fala*sin(z*3.7-czas*27.+1.3);
  vec2 q=x.xy/(vec2(mix(dysza.x,min(dysza.x,dysza.y*1.35),sm),dysza.y*mix(1.,1.25,sm))*(1.-.45*t)); q*=q;
  float r=mix(q.x*q.x+q.y*q.y,q.x+q.y,sm*.85+.15), zn=1.-smoothstep(.45,1.,t), we=z<0.?wlot*.45:1.;
  vec2 br=smoothstep(vec2(${bok},${pion}),vec2(${(bok * .72).toFixed(3)},${(pion * .72).toFixed(3)}),abs(x.xy)); zn*=br.x*br.y*we;
  /* węzły fali uderzeniowej: romby co ${(.62).toFixed(2)} m, coraz słabsze */
  float f=abs(fract(z/.62+.12)-.5)*2., romb=z<0.?0.:exp(-3.6*(sqrt(q.x+q.y)*.8+f))*exp(-t*2.2);
E+=zn*(vec3(1.,.86,.62)*(exp(-r*3.-t*7.)*1.7+romb*3.2)+vec3(1.,.40,.07)*exp(-r*1.7-t*2.2)*1.5+vec3(.20,.24,1.)*(exp(-r*.75)-exp(-r*2.6))*exp(-t*1.3)*.44);
 }
 E=max(E*krok*moc*min(2.3,.4/dysza.y)-.006,0.); vec3 k=(1.-exp(-E))*dzien; float m=max(k.r,max(k.g,k.b));
 gl_FragColor=vec4(k,m*.7);
#include <film_winieta>
}`,
    });
    const s = new THREE.Mesh(g, mat); s.name = 'plomien silnikow'; s.visible = false; gra.samolot.obiekt.add(s); return s;
  }
  const model = zrob({ srodki: [[-.72, -.41], [.72, -.41]], a: .46, b: .17, wylot: 5.36, dno: 4.55 });
  const bryly = zrob({ srodki: [[0, 0]], a: .36, b: .36, wylot: 7.1, dno: 6.3 });
  let czas = 0, gotowe = false;
  const stan = L.plomien = { wl: false };

  L.efekty.dodaj('plomien', {
    wlacz() { stan.wl = true; if (!gotowe) { gotowe = true; gra.renderer.compile(model, gra.kamera, gra.scena); } },
    wylacz() { stan.wl = false; model.visible = bryly.visible = false; },
    klatka(g, dt) {
      const s = g.stan, f = Math.max(0, Math.min(1, (s.silnik - .75) / .25)), m = !!g.samolot.gotowy, widac = f > .01 && !s.rozbity;
      model.visible = widac && m; bryly.visible = widac && !m; if (!widac) return;
      if (g.gramy) czas = (czas + dt) % 1000;
      const drga = .5 * Math.sin(czas * 29) + .3 * Math.sin(czas * 43.7 + 1) + .2 * Math.sin(czas * 67.1 + 2);
      U.czas.value = czas; U.dl.value = (2.2 + 4 * f) * (1 + .035 * drga); U.moc.value = Math.min(1, f * 7) * (.45 + .55 * f) * (1 + .06 * drga);
      U.dzien.value = L.efekty.lista.find(p => p.id === 'zlota').dziala ? .97 : .86;
    },
  });
})();
