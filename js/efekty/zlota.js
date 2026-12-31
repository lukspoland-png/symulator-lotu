/* EFEKTY: „Złota godzina”, „Chmury wolumetryczne”, „Smugi światła”, „Rozbłyski słońca”.
   Chmury: przy starcie karta liczy bryłę 3D (gęstość + ile słońca dochodzi do każdego miejsca), więc w locie wystarczy
   jeden odczyt na krok promienia zamiast osobnego marszu do słońca. Promienie idą w małym obrazie, a kolejne klatki
   wygładzają ziarno. Smugi, cienie na ziemi i mgiełka korzystają z tego samego małego obrazu.
   Kolejność w klatce: 1. odległość terenu i sylwetki, 2. marsz przez chmury, 3. złożenie z poprzednią klatką, 4. smugi,
   5. warstwa przed terenem. Potem zwykły obraz gry: bryły, „zasłona” na wszystko dalej niż samolot, a na końcu niebo. */
(function () {
  const L = globalThis.LOT, gra = L.gra, { renderer: R, scena, kamera, swiat } = gra, T = L.teren, V3 = THREE.Vector3, V4 = THREE.Vector4, M4 = THREE.Matrix4;
  const BOK = 20480, BAZA = 950, GRUB = 2300, SIG = .010, N = 256, W = 40;
  const JAKOSC = { niska: { dziel: 6, krokow: 26, rosnie: .115, min: 85, udzial: .08, ziarno: .85 }, srednia: { dziel: 5, krokow: 38, rosnie: .08, min: 65, udzial: .09, ziarno: .7 }, wysoka: { dziel: 4, krokow: 56, rosnie: .055, min: 45, udzial: .11, ziarno: .5 } };
  const wl = { zlota: false, chmury: false, smugi: false, rozblyski: false }, KLUCZ = 'symulator-lotu-chmury';
  let jakosc = 'niska'; try { const z = localStorage.getItem(KLUCZ); if (JAKOSC[z]) jakosc = z; } catch { /* tryb prywatny */ }

  /* ---------- słońce i światło ---------- */
  const DZIEN = swiat.kierunekSlonca.clone(), az = -28 * Math.PI / 180, el = 11 * Math.PI / 180;
  const ZLOTO = new V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const lin = h => { const c = new THREE.Color(h); return new V3(c.r, c.g, c.b); };
  const stareSwiatlo = { slonce: swiat.slonce.color.clone(), mocS: swiat.slonce.intensity, gora: swiat.wypelnienie.color.clone(), dol: swiat.wypelnienie.groundColor.clone(), mocW: swiat.wypelnienie.intensity, mgla: L.kolorHoryzontu.clone(), blisko: scena.fog.near, daleko: scena.fog.far, chmury: L.materialy.chmury.emissive.clone() };
  const cienKam = swiat.slonce.shadow.camera, stareCienie = { bok: cienKam.right, mapa: swiat.slonce.shadow.mapSize.x, daleko: cienKam.far };
  function ustawCienie(bok, mapa, daleko) {
    cienKam.left = cienKam.bottom = -bok; cienKam.right = cienKam.top = bok; cienKam.far = daleko; cienKam.updateProjectionMatrix();
    const s = swiat.slonce.shadow; if (s.mapSize.x !== mapa) { s.mapSize.set(mapa, mapa); if (s.map) { s.map.dispose(); s.map = null; } }
  }
  function ustawSwiatlo(tak) {
    const s = stareSwiatlo;
    swiat.kierunekSlonca.copy(tak ? ZLOTO : DZIEN);
    if (tak) {
      swiat.slonce.color.set(0xffc690); swiat.slonce.intensity = 4.1; swiat.wypelnienie.color.set(0xa3b4dc); swiat.wypelnienie.groundColor.set(0x6e6c68); swiat.wypelnienie.intensity = 1.5;
      L.kolorHoryzontu.set(0xbfaaa8); scena.fog.near = 3500; scena.fog.far = 32000; L.materialy.chmury.emissive.set(0x86788c); ustawCienie(90, 2048, 2400);
    } else {
      swiat.slonce.color.copy(s.slonce); swiat.slonce.intensity = s.mocS; swiat.wypelnienie.color.copy(s.gora); swiat.wypelnienie.groundColor.copy(s.dol); swiat.wypelnienie.intensity = s.mocW;
      L.kolorHoryzontu.copy(s.mgla); scena.fog.near = s.blisko; scena.fog.far = s.daleko; L.materialy.chmury.emissive.copy(s.chmury); ustawCienie(stareCienie.bok, stareCienie.mapa, stareCienie.daleko);
    }
    L.hdri?.swiatlo();
  }

  /* ---------- wspólny kod shaderów ---------- */
  const g = v => Array.isArray(v) ? `vec3(${v.map(x => x.toFixed(5)).join()})` : `vec3(${lin(v).toArray().map(x => x.toFixed(5)).join()})`;
  const NIEBO = `
#ifndef TONE_MAPPING
uniform float film;
#undef FILM
#define FILM (film>.5)
#endif
uniform vec3 slonce; uniform float zlota;
vec3 nieboKolor(vec3 d){
 float y=max(d.y,0.), mu=clamp(dot(d,slonce),-1.,1.);
 if(zlota<.5) return mix(${g(0xb7cfe0)},${g(0x3f7fc0)},pow(y,.55));
 vec3 c=mix(${g(0xb9a3ad)},${g(0xffb25c)},pow(.5+.5*mu,4.));
 c=mix(c,${g(0x6f93bd)},smoothstep(0.,.30,y)); c=mix(c,${g(0x1f3f78)},smoothstep(.12,.85,y));
 float m=max(mu,0.); return c+pow(m,10.)*.20*${g(0xffa040)}+pow(m,90.)*.34*${g(0xffc070)}+pow(m,1400.)*1.1*${g(0xffe2ae)};
}
/* miękkie jasne miejsca: powyżej 0,7 jasność narasta coraz wolniej, a kolor zostaje */
vec3 lagodnie(vec3 c){ float m=max(c.r,max(c.g,c.b)); if(FILM||zlota<.5||m<.72) return c; float n=.72+.28*(1.-exp(-(m-.72)/.55)); return mix(c*n/m,n*vec3(1.,.90,.70),smoothstep(.85,2.6,m)*.80); }
vec3 tarcza(vec3 d,vec3 c){ float mu=dot(d,slonce); return zlota<.5?mix(c,FILM?vec3(5.,4.6,3.8):vec3(1.,.97,.88),smoothstep(.99955,.9998,mu)):c+smoothstep(.99988,.99996,mu)*vec3(5.,4.2,3.); }
`;
  const PROMIEN = `uniform mat4 obrot; uniform vec2 tany; uniform vec3 kam;
vec3 promien(vec2 uv){ return normalize((obrot*vec4((uv*2.-1.)*tany,-1.,0.)).xyz); }
`;
  const POLE = `uniform vec2 wiatr; const float BOK=${BOK.toFixed(1)},BAZA=${BAZA.toFixed(1)},GRUB=${GRUB.toFixed(1)};
`;
  const pelny = new THREE.BufferGeometry(); pelny.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const przejscie = (fragment, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, vertexShader: 'out vec2 uv0; void main(){ uv0=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'in vec2 uv0;\n' + fragment });
  const plotno = new THREE.Mesh(pelny); plotno.frustumCulled = false; const scenaP = new THREE.Scene(); scenaP.add(plotno); const aparat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const rysuj = (mat, cel, warstwa = 0) => { plotno.material = mat; R.setRenderTarget(cel, warstwa); R.render(scenaP, aparat); };

  /* ---------- wypiekanie bryły chmur ---------- */
  const SZUMY = `
uvec3 miesz(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 los3(ivec3 p,int ziarno){ return vec3(miesz(uvec3(p+ivec3(ziarno*17,ziarno*31,ziarno*7)+4096)))/4294967295.; }
ivec3 zawin(ivec3 p,ivec3 F){ return ((p%F)+F)%F; }
float grad2(vec2 p,int F,int ziarno){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); float r[4];
 for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); ivec3 q=zawin(ivec3(i+o,0),ivec3(F,F,1)); float a=los3(q,ziarno).x*6.2831853; r[k]=dot(vec2(cos(a),sin(a)),f-vec2(o)); }
 return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y); }
float fbm2(vec2 p,int F,int ile,int ziarno){ float s=0.,w=1.,n=0.; for(int i=0;i<ile;i++){ s+=w*grad2(p*float(F),F,ziarno+i); n+=w; w*=.5; F*=2; } return .5+s/n*.9; }
/* kłęby: 1 w środku komórki, 0 daleko; okresowe w x i z, w y według Fy */
float klab(vec3 p,int F,int Fy,int ziarno){ p*=float(F); ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float m=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 o=vec3(x,y,z), d=o+los3(zawin(i+ivec3(x,y,z),ivec3(F,Fy,F)),ziarno)-f; m=min(m,dot(d,d)); } return 1.-min(1.,sqrt(m)); }
`;
  const bryla = () => { const t = new THREE.WebGL3DRenderTarget(N, N, W, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, generateMipmaps: false }); const x = t.texture; x.minFilter = x.magFilter = THREE.LinearFilter; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.wrapR = THREE.ClampToEdgeWrapping; return t; };
  const obraz = (w, h, ile = 1, typ = THREE.HalfFloatType, filtr = THREE.LinearFilter) => new THREE.WebGLRenderTarget(w, h, { count: ile, depthBuffer: false, type: typ, format: THREE.RGBAFormat, minFilter: filtr, magFilter: filtr, generateMipmaps: false });
  let chmura = null, detal = null, cien = null, cienCPU = null;
  function wypiecz() {
    const stary = R.getRenderTarget(), surowa = bryla(), gestosc = bryla(); chmura = bryla(); detal = new THREE.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, generateMipmaps: false });
    detal.texture.minFilter = detal.texture.magFilter = THREE.LinearFilter; detal.texture.wrapS = detal.texture.wrapT = detal.texture.wrapR = THREE.RepeatWrapping;
    cien = obraz(512, 512, 1, THREE.UnsignedByteType); cien.texture.wrapS = cien.texture.wrapT = THREE.RepeatWrapping;
    const wys = { value: 0 }, G = { value: gestosc.texture };
    const m1 = przejscie(`uniform float wys; out vec4 o;${SZUMY}
void main(){ float h=wys; vec2 q=uv0; float c=fbm2(q,5,4,1), c2=fbm2(q,8,3,9); float pok=smoothstep(.47,.70,c), gora=.16+.84*smoothstep(.46,.70,c*.6+c2*.4);
 float prof=smoothstep(0.,.06,h)*(1.-smoothstep(gora*.5,gora,h)); vec3 p=vec3(q.x,h*${(GRUB / BOK).toFixed(5)},q.y);
 float w=.5*klab(p,13,97,20)+.3*klab(p,27,97,21)+.2*klab(p,55,97,22); float d=sqrt(pok)*prof, e=(1.-w)*1.12; d=clamp((d-e)/max(1.-e,.2),0.,1.); o=vec4(min(1.,d*2.2),0.,0.,1.); }`, { wys });
    for (let i = 0; i < W; i++) { wys.value = (i + .5) / W; rysuj(m1, surowa, i); }
    /* wygładzenie: bez niego z bliska i z daleka widać warstwy i kolumny bryły */
    const m1b = przejscie(`uniform float wys; uniform sampler3D G; out vec4 o; void main(){ float s=0.,n=0.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 d=vec3(x,y,z); float w=exp(-dot(d,d)*.85); s+=w*textureLod(G,vec3(uv0,wys)+d*vec3(${(1 / N).toFixed(6)},${(1 / N).toFixed(6)},${(1 / W).toFixed(6)}),0.).r; n+=w; } o=vec4(s/n,0.,0.,1.); }`, { wys, G: { value: surowa.texture } });
    for (let i = 0; i < W; i++) { wys.value = (i + .5) / W; rysuj(m1b, gestosc, i); }
    /* światło: dwa kierunki słońca naraz (złota godzina i dzień), żeby przełącznik działał od razu */
    const m2 = przejscie(`uniform float wys; uniform sampler3D G; uniform vec3 sZ,sD; out vec4 o; ${POLE}
float droga(vec3 p,vec3 s){ float t=0.,g=0.,dt=90.; for(int i=0;i<20;i++){ vec3 q=p+s*(t+dt*.5); float h=(q.y-BAZA)/GRUB; if(h>1.) break; g+=textureLod(G,vec3(q.xz/BOK,h),0.).r*dt; t+=dt; dt*=1.16; } return g*${(SIG * .55).toFixed(5)}; }
float swiatlo(float t){ return .75*exp(-t)+.25*exp(-t*.2); }
void main(){ vec3 p=vec3(uv0.x*BOK,BAZA+wys*GRUB,uv0.y*BOK); o=vec4(texture(G,vec3(uv0,wys)).r,swiatlo(droga(p,sZ)),swiatlo(droga(p,sD)),1.); }`, { wys, G, sZ: { value: ZLOTO }, sD: { value: DZIEN }, wiatr: { value: new THREE.Vector2() } });
    for (let i = 0; i < W; i++) { wys.value = (i + .5) / W; rysuj(m2, chmura, i); }
    const m3 = przejscie(`uniform float wys; out vec4 o;${SZUMY}
void main(){ vec3 p=vec3(uv0,wys); float a=.55*klab(p,4,4,40)+.3*klab(p,8,8,41)+.15*klab(p,16,16,42); o=vec4(a,0.,0.,1.); }`, { wys });
    for (let i = 0; i < 64; i++) { wys.value = (i + .5) / 64; rysuj(m3, detal, i); }
    /* cień chmur na wysokości ich podstawy: R złota godzina, G dzień */
    const m4 = przejscie(`uniform sampler3D G; uniform vec3 sZ,sD; out vec4 o; ${POLE}
float cien(vec3 s){ float g=0.,dl=GRUB/s.y/64.; for(int i=0;i<64;i++){ float t=(float(i)+.5)*dl; g+=textureLod(G,vec3((uv0*BOK+s.xz*t)/BOK,s.y*t/GRUB),0.).r; } return g*dl; }
void main(){ o=vec4(exp(-cien(sZ)*${(SIG * .22).toFixed(5)}),exp(-cien(sD)*${(SIG * .5).toFixed(5)}),0.,1.); }`, { G, sZ: { value: ZLOTO }, sD: { value: DZIEN }, wiatr: { value: new THREE.Vector2() } });
    rysuj(m4, cien); cienCPU = new Uint8Array(512 * 512 * 4); R.readRenderTargetPixels(cien, 0, 0, 512, 512, cienCPU);
    R.setRenderTarget(stary); gestosc.dispose(); surowa.dispose(); for (const m of [m1, m1b, m2, m3, m4]) m.dispose();
  }
  /* początkowe położenie chmur: ze startu słońce świeci przez prześwit, a chmury są tuż obok */
  function najlepszyWiatr() {
    const t = BAZA / ZLOTO.y, J = 512 / BOK, c = (x, z) => cienCPU[(((z % 512) + 512) % 512 * 512 + ((x % 512) + 512) % 512) * 4] / 255; let naj = -9, o = [0, 0];
    for (let x = 0; x < 512; x += 6) for (let z = 0; z < 512; z += 6) { const w = 1.5 * c(x, z) + .5 * Math.min(c(x + 5, z), c(x - 5, z), c(x, z + 5), c(x, z - 5)) - (c(x + 24, z) + c(x - 24, z) + c(x + 38, z + 10) + c(x - 38, z - 10)) / 4; if (w > naj) { naj = w; o = [x, z]; } }
    return new THREE.Vector2(ZLOTO.x * t - o[0] / J, ZLOTO.z * t + 1330 - o[1] / J);
  }

  /* ---------- wspólne wartości ---------- */
  const U = { film: L.film.wl, slonce: { value: swiat.kierunekSlonca }, zlota: { value: 0 }, obrot: { value: new M4() }, tany: { value: new THREE.Vector2() }, kam: { value: new V3() }, wiatr: { value: new THREE.Vector2() } };
  const M = {}, cele = {};
  function zbudujMaterialy() {
    /* 1. odległość terenu (R) i sylwetki samolotu, kokpitu albo dawnych chmur (G) */
    M.teren = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 p; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'varying vec3 p; void main(){ gl_FragColor=vec4(distance(p,cameraPosition),0.,0.,1.); }' });
    M.sylwetka = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: '#ifdef CZESCI\nuniform mat4 cz[CZESCI]; attribute float czesc;\n#endif\nvoid main(){ vec4 q=vec4(position,1.);\n#ifdef USE_INSTANCING\n q=instanceMatrix*q;\n#endif\n#ifdef CZESCI\n q=cz[int(czesc+.5)]*q;\n#else\n q=modelViewMatrix*q;\n#endif\n gl_Position=projectionMatrix*q; }', fragmentShader: 'void main(){ gl_FragColor=vec4(0.,1.,0.,0.); }' });
    /* budynki i drzewa (B = 1000 / odległość, więc większe = bliżej): chmura za nimi nie może rysować się przed nimi */
    M.przeszkoda = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'varying vec3 p; void main(){ vec4 q=vec4(position,1.);\n#ifdef USE_INSTANCING\n q=instanceMatrix*q;\n#endif\n p=(modelMatrix*q).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'varying vec3 p; void main(){ gl_FragColor=vec4(0.,0.,1000./distance(p,cameraPosition),0.); }' });
    M.budynek = M.przeszkoda.clone(); M.budynek.fragmentShader = M.przeszkoda.fragmentShader.replace(',0.); }', ',2.); }');   /* A = 2: budynek */
    /* 2. marsz przez chmury: calosc = bez terenu (na niebo), przed = tylko to, co jest przed terenem */
    M.marsz = przejscie(`precision highp sampler3D; uniform sampler3D bryla,detal; uniform sampler2D teren; uniform vec2 piks,drgnij; uniform float faza,rosnie,krokMin; uniform int krokow;
layout(location=0) out vec4 calosc; layout(location=1) out vec4 przed; layout(location=2) out vec4 gleb;
${NIEBO}${PROMIEN}${POLE}
float hg(float c,float k){ return (1.-k*k)/pow(max(1.+k*k-2.*k*c,1e-4),1.5)*.0795775; }
void main(){
 vec2 uv=uv0+drgnij*piks; vec3 d=promien(uv); float blisko=1e6,daleko=0.;
 for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec4 q=textureLod(teren,uv0+vec2(x,y)*piks,0.); float r=q.r<1.?1e6:q.r; blisko=min(blisko,min(r,q.b>0.?1000./q.b:1e6)); daleko=max(daleko,r); }
 if(d.y<0.){ float w=(${T.WODA.toFixed(1)}-kam.y)/d.y; if(w>0.){ blisko=min(blisko,w); daleko=min(daleko,w); } }
 float t0=0.,t1=38000.; bool pusto=false;
 if(kam.y<BAZA){ if(d.y<.004) pusto=true; else { t0=(BAZA-kam.y)/d.y; t1=min(t1,(BAZA+GRUB-kam.y)/d.y); } }
 else if(kam.y>BAZA+GRUB){ if(d.y>-.004) pusto=true; else { t0=(BAZA+GRUB-kam.y)/d.y; t1=min(t1,(BAZA-kam.y)/d.y); } }
 else { if(d.y>1e-4) t1=min(t1,(BAZA+GRUB-kam.y)/d.y); else if(d.y<-1e-4) t1=min(t1,(BAZA-kam.y)/d.y); }
 t1=min(t1,daleko); calosc=vec4(0.,0.,0.,1.); przed=calosc; gleb=vec4(20000.,0.,0.,1.); if(pusto||t0>=t1) return;
 float mu=dot(d,slonce), faz=zlota>.5?.55*hg(mu,.72)+.45*hg(mu,-.15)+.02:.45*hg(mu,.6)+.55*hg(mu,-.1)+.03;
 vec3 sl=zlota>.5?${g(0xffae66)}*11.5:vec3(1.,.96,.90)*15., ag=zlota>.5?${g(0x8f9fc4)}*.52:${g(0xc9dcf0)}*.62, ad=zlota>.5?${g(0x75606a)}*.24:${g(0x8a9aa8)}*.42, tlo=nieboKolor(normalize(vec3(d.x,max(d.y,.02),d.z)));
 float t=t0,Tr=1.,sw=0.,sg=0.; vec3 c=vec3(0.); bool wziete=blisko>=t1; float los=fract(faza+52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 for(int i=0;i<krokow;i++){
  float dt=min(max(krokMin,t*rosnie),1500.), s=t+dt*fract(los+float(i)*.618034); if(t>=t1||Tr<.02) break;
  if(!wziete&&s>blisko){ przed=vec4(c,Tr); wziete=true; }
  vec3 p=kam+d*s; float h=(p.y-BAZA)/GRUB; if(h<0.||h>1.||s>t1){ t+=dt; continue; }
  vec3 b=textureLod(bryla,vec3((p.xz-wiatr)/BOK,h),0.).rgb; float q=b.r*smoothstep(36000.,17000.,s);
  if(q>.004){
   if(s<16000.){ float n=textureLod(detal,(p-vec3(wiatr.x,0.,wiatr.y))/610.,0.).r, e=smoothstep(.70,.34,n)*.92*(1.-q*.55)*smoothstep(16000.,7000.,s); q=clamp((q-e)/max(1.-e,.25),0.,1.); }
   float a=exp(-q*${SIG.toFixed(4)}*dt), l=zlota>.5?b.g:b.b; vec3 S=sl*l*faz+mix(ad,ag,pow(h,.7)); S=mix(S,tlo,1.-exp(-s/19000.));
   c+=S*Tr*(1.-a); sg+=s*Tr*(1.-a); sw+=Tr*(1.-a); Tr*=a; t+=dt;
  } else t+=dt*1.35;
 }
 if(Tr<.02) Tr=0.; calosc=vec4(c,Tr); if(!wziete||blisko>=t1) przed=calosc; if(sw>0.) gleb.r=sg/sw;
}`, { ...U, bryla: { value: chmura.texture }, detal: { value: detal.texture }, teren: { value: null }, piks: { value: new THREE.Vector2() }, drgnij: { value: new THREE.Vector2() }, faza: { value: 0 }, rosnie: { value: 0 }, krokMin: { value: 0 }, krokow: { value: 1 } });
    /* 3. złożenie z poprzednią klatką, przesuniętą tam, gdzie chmura była przed chwilą; ograniczenie do sąsiadów usuwa smużenie */
    M.zloz = przejscie(`uniform sampler2D nC,nP,nG,sC,sP; uniform mat4 poprz; uniform vec2 piks,dw; uniform float udzial,ziarno;
layout(location=0) out vec4 calosc; layout(location=1) out vec4 przed; ${PROMIEN}
void main(){ vec4 a=texture(nC,uv0),b=texture(nP,uv0); vec3 p=kam+promien(uv0)*texture(nG,uv0).r; p.xz-=dw; vec4 q=poprz*vec4(p,1.); vec2 u=q.xy/q.w*.5+.5;
 vec4 a0=a,a1=a,b0=b,b1=b,sa=a*2.,sb=b*2.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ if(x==0&&y==0) continue; vec2 o=uv0+vec2(x,y)*piks; vec4 e=textureLod(nC,o,0.),f=textureLod(nP,o,0.); float wg=x*y==0?1.:.6; sa+=e*wg; sb+=f*wg; a0=min(a0,e); a1=max(a1,e); b0=min(b0,f); b1=max(b1,f); }
 /* sąsiedzi wygładzają ziarno z rzadkich kroków */ a=mix(a,sa/8.4,ziarno); b=mix(b,sb/8.4,ziarno);
 float w=(q.w<=0.||any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.))))?1.:udzial;
 calosc=mix(clamp(texture(sC,u),a0,a1),a,w); przed=mix(clamp(texture(sP,u),b0,b1),b,w); }`, { ...U, nC: { value: null }, nP: { value: null }, nG: { value: null }, sC: { value: null }, sP: { value: null }, poprz: { value: new M4() }, piks: { value: new THREE.Vector2() }, dw: { value: new THREE.Vector2() }, udzial: { value: 1 }, ziarno: { value: .8 } });
    /* 4. smugi: ile jasnego nieba widać na drodze od punktu do słońca */
    M.smugi = przejscie(`uniform sampler2D chm,teren; uniform vec2 sl2; uniform float jest,aspekt; out vec4 o;
void main(){ vec2 k=(sl2-uv0)*.92/36., u=uv0; float s=0.,w=1.,n=0.; for(int i=0;i<36;i++){ u+=k; vec4 t=textureLod(teren,u,0.); float m=(t.r<1.?1.:0.)*(1.-min(1.,t.g))*textureLod(chm,u,0.).a; vec2 z=(u-sl2)*vec2(aspekt,1.); s+=w*m*exp(-dot(z,z)*16.); n+=w; w*=.975; }
 vec2 r=(uv0-sl2)*vec2(aspekt,1.); o=vec4(vec3(s/n*jest*exp(-length(r)*1.5)),1.); }`, { chm: { value: null }, teren: { value: null }, sl2: { value: new THREE.Vector2() }, jest: { value: 0 }, aspekt: { value: 1 } });
    /* 5. warstwa na teren: chmury przed nim, cień chmur, ciepła mgiełka i smugi. Zapis już w kolorach ekranu */
    M.warstwa = przejscie(`uniform sampler2D przedT,teren,cien,smugiT; uniform float saChmury,moc,odKam; uniform vec3 kolSmug; out vec4 o; ${NIEBO}${PROMIEN}${POLE}
vec3 ekr(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(.4166667))-.055,step(.0031308,c)); }
void main(){ vec3 d=promien(uv0); float s=texture(teren,uv0).r; bool brak=s<1.; if(brak) s=d.y>0.?7000.:40000.; if(d.y<0.) s=min(s,(${T.WODA.toFixed(1)}-kam.y)/d.y); float s0=s; vec3 p=kam+d*s; vec4 c=saChmury>.5?texture(przedT,uv0):vec4(0.,0.,0.,1.); float Tr=c.a,cienie=1.; vec3 S=c.rgb;
 /* cień chmury na budynku liczy się z miejsca budynku, nie terenu za nim */
 vec4 bu=texture(teren,uv0); if(bu.a>1.5){ float b=1000./max(bu.b,.001); if(b<s||brak){ s=b; p=kam+d*s; brak=false; } } float sc=s; s=s0;
 if(saChmury>.5&&!brak&&sc<30000.){ vec2 q=(p.xz+slonce.xz*max(0.,BAZA-p.y)/slonce.y-wiatr)/BOK; vec4 k=texture(cien,q); float j=zlota>.5?smoothstep(.04,.62,k.r):smoothstep(.02,.75,k.g); float w=smoothstep(odKam,odKam*3.5,sc)*(1.-smoothstep(9000.,26000.,sc)); cienie=mix(1.,mix(zlota>.5?.50:.55,1.,j),w); }
 /* mgiełka zastępuje kolor terenu kolorem nieba nad horyzontem, więc daleki brzeg świata zlewa się z niebem */
 if(zlota>.5){ float m=max(dot(d,slonce),0.), a=(1.-exp(-s/15000.))*mix(.06+.34*pow(m,5.),1.,smoothstep(16000.,38000.,s))*smoothstep(odKam,odKam*10.,s); S+=a*Tr*nieboKolor(normalize(vec3(d.x,.012,d.z)))*.92; Tr*=1.-a; }
 S+=texture(smugiT,uv0).r*moc*.6*kolSmug*smoothstep(odKam,1500.,s); o=vec4(ekr(lagodnie(S)),(1.-pow(clamp(1.-Tr,0.,1.),.4545))*pow(cienie,.4545)); }`, { ...U, przedT: { value: null }, teren: { value: null }, cien: { value: cien.texture }, smugiT: { value: null }, saChmury: { value: 0 }, moc: { value: 0 }, odKam: { value: 40 }, kolSmug: { value: new V3() } });
    /* niebo na dnie głębi, razem z chmurami i smugami; lekkie ziarno 1/255 przeciw pasom na przejściach */
    M.niebo = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, chm: { value: null }, smugiT: { value: null }, saChmury: { value: 0 }, moc: { value: 0 }, kolSmug: { value: new V3() }, rozm: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec3 k; void main(){ k=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w; }',
      fragmentShader: `uniform sampler2D chm,smugiT; uniform float saChmury,moc; uniform vec3 kolSmug; uniform vec2 rozm; varying vec3 k; ${NIEBO}
void main(){ vec3 d=normalize(k); vec2 u=gl_FragCoord.xy/rozm; vec3 c=tarcza(d,nieboKolor(d)); if(saChmury>.5){ vec4 q=texture2D(chm,u); c=c*q.a+q.rgb; } c+=texture2D(smugiT,u).r*moc*kolSmug; gl_FragColor=vec4(lagodnie(c),1.);
#include <colorspace_fragment>
 if(!FILM) gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
#include <film>
}` });
    /* rozbłyski: widoczność słońca sprawdza shader wierzchołków w małym obrazie, więc zanikają płynnie */
    M.flara = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { chm: { value: null }, teren: { value: null }, sl2: { value: new THREE.Vector2() }, jest: { value: 0 }, aspekt: { value: 1 }, saChmury: { value: 0 } },
      vertexShader: `uniform sampler2D chm,teren; uniform vec2 sl2; uniform float jest,aspekt,saChmury; attribute vec4 gdzie; attribute vec3 barwa; varying vec2 q; varying vec3 b; varying float typ;
void main(){ float w=0.; for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=.0035*sqrt(float(i)+.5); vec2 u=sl2+vec2(cos(a)/aspekt,sin(a))*r; vec4 t=textureLod(teren,u,0.); float n=u.x<0.||u.x>1.||u.y<0.||u.y>1.?0.:1.; w+=n*(t.r<1.?1.:0.)*(1.-min(1.,t.g))*(saChmury>.5?textureLod(chm,u,0.).a:1.); }
 w=w/16.*jest; w*=w; vec2 s=sl2*2.-1., brzeg=smoothstep(vec2(1.),vec2(.8),abs(s)); w*=brzeg.x*brzeg.y; q=position.xy; b=barwa*w; typ=gdzie.w; vec2 o=mix(s,-s,gdzie.x*.5)+position.xy*gdzie.yz*vec2(1./aspekt,1.); gl_Position=w<.003?vec4(2.,2.,2.,1.):vec4(o,0.,1.); }`,
      fragmentShader: 'varying vec2 q; varying vec3 b; varying float typ; void main(){ float r=length(q),a; if(typ<.5){ a=max(0.,1.-r); a*=a*a; } else if(typ<1.5) a=smoothstep(1.,.88,r)*(.35+.65*r*r); else if(typ<2.5) a=smoothstep(.10,0.,abs(r-.86)); else { a=max(0.,1.-abs(q.x)); a=a*a*a*exp(-q.y*q.y*9.); } gl_FragColor=vec4(b*a,1.);\n#include <film_winieta>\n }' });
  }

  /* ---------- obiekty w scenie gry ---------- */
  const niebo = swiat.niebo, nieboStare = niebo.material, nieboKol = niebo.renderOrder;
  let flara = null; const scenaT = new THREE.Scene(), scenaS = new THREE.Scene(); scenaT.matrixWorldAutoUpdate = scenaS.matrixWorldAutoUpdate = false;
  function zbudujObiekty() {
    /* gdzie: położenie na osi słońce-środek (0 słońce, 2 druga strona), szerokość, wysokość, rodzaj */
    const L1 = [[0, .75, .75, 0, .20, .115, .05], [0, .95, .03, 3, .17, .11, .06], [.55, .055, .055, 1, .035, .028, .012], [.82, .03, .03, 1, .02, .035, .03], [1.25, .10, .10, 1, .030, .016, .008], [1.5, .17, .17, 2, .018, .022, .030], [1.85, .24, .24, 1, .012, .014, .022]];
    const p = [], q = [], b = []; for (const [os, sx, sy, ty, r, gg, bb] of L1) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(x, y, 0); q.push(os, sx, sy, ty); b.push(r, gg, bb); }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ge.setAttribute('gdzie', new THREE.Float32BufferAttribute(q, 4)); ge.setAttribute('barwa', new THREE.Float32BufferAttribute(b, 3));
    flara = new THREE.Mesh(ge, M.flara); flara.frustumCulled = false; flara.renderOrder = 100; flara.visible = false; flara.name = 'rozblyski'; scena.add(flara);
    { const s = swiat.teren.children[0], k = L.kawalkami(new THREE.Mesh(s.geometry, M.teren), s.userData.kawalki); k.matrixAutoUpdate = false; scenaT.add(k); }
    /* dno pod wodą nie jest rysowane; w obrazie odległości zastępuje je płaska płyta na jego głębokości, żeby woda nie wyszła na niebo */
    { const k = new THREE.Mesh(new THREE.PlaneGeometry(T.BOK, T.BOK).rotateX(-Math.PI / 2).translate(0, -70, 0), M.teren); k.matrixAutoUpdate = false; k.renderOrder = .5; scenaT.add(k); }
  }
  /* sylwetki zasłaniające słońce: duże części samolotu, a z kokpitu jego wnętrze */
  let sylwetki = [], wersjaS = '', paski = null; const przeszkody = new THREE.Group(); przeszkody.matrixAutoUpdate = false; scenaT.add(przeszkody);
  function odswiezSylwetki() {
    const j = L.znajdz('odrzutowiec: model'), v = [!!j, wl.chmury, !!gra.samolot.gotowy].join(); if (v === wersjaS) return; wersjaS = v; scenaS.clear(); sylwetki = [];
    const dodaj = (o, kto) => { const k = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, M.sylwetka, o.count) : new THREE.Mesh(o.geometry, M.sylwetka); if (o.isInstancedMesh) { k.instanceMatrix = o.instanceMatrix; k.frustumCulled = false; } k.matrixAutoUpdate = false; k.matrixWorldAutoUpdate = false; scenaS.add(k); sylwetki.push({ o, k, kto }); };
    /* przeszkody dla chmur: budynki w całości, drzewa jako wąskie skrzyżowane paski (obraz odległości i tak jest mały) */
    przeszkody.clear(); const lot = L.znajdz('lotnisko: modele'), jest = !!gra.samolot.gotowy, zam = swiat.lotnisko.userData.zamienne;
    const bud = []; if (lot && jest) lot.traverse(o => { if (o.isMesh) bud.push(o); }); swiat.lotnisko.traverse(o => { if (o.isMesh && o.castShadow && !(jest && zam.includes(o))) bud.push(o); });
    for (const o of bud) { o.updateWorldMatrix(true, false); const k = new THREE.Mesh(o.userData.zew || o.geometry, M.budynek); k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; k.matrixWorld.copy(o.matrixWorld); k.renderOrder = 1; przeszkody.add(k); }
    if (!paski) { paski = new THREE.InstancedMesh(THREE.mergeGeometries([0, Math.PI / 2].map(a => new THREE.PlaneGeometry(.15, .88).translate(0, .44, 0).rotateY(a))), M.przeszkoda, T.drzewa.length); T.drzewa.forEach((d, i) => paski.setMatrixAt(i, new M4().makeScale(d.w, d.w, d.w).setPosition(d.x, d.y - .3, d.z))); paski.frustumCulled = false; paski.matrixAutoUpdate = false; paski.renderOrder = 1; L.chowajDrzewa(paski, T.drzewa); }
    przeszkody.add(paski);
    if (j) { const l = []; j.traverse(o => { if (!o.isMesh || o.material.transparent || !o.material.isMeshStandardMaterial) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius * o.getWorldScale(new V3()).x > 1.1) l.push({ o, g: o.userData.zew || o.geometry }); }); const k = L.razem(l, M.sylwetka, true); k.matrixAutoUpdate = k.matrixWorldAutoUpdate = false; scenaS.add(k); sylwetki.push({ o: j, k, kto: 'model' }); }
    gra.samolot.bryly.traverse(o => { if (o.isMesh && !o.material.transparent && o.geometry.attributes.position.count > 20) dodaj(o, 'bryly'); });
    const k3 = L.kokpit3d?.grupa; if (k3) dodaj(k3.children.find(o => o.isMesh), 'kokpit'); if (!wl.chmury) dodaj(swiat.chmury, 'chmury');
  }

  /* ---------- co klatkę ---------- */
  const rozm = new THREE.Vector2(), starePV = new M4(), PV = new M4(), odwr = new M4(), sp = new V4(), staryWiatr = new THREE.Vector2(); let ktory = 0, nrKl = 0, pierwsza = true;
  function celeNa(w, h) {
    const k = [w, h, jakosc].join(); if (cele.k === k) return; for (const c of Object.values(cele)) c?.dispose?.(); const d = JAKOSC[jakosc].dziel, a = Math.ceil(w / d), b = Math.ceil(h / d);
    Object.assign(cele, { k, a, b, teren: new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), marsz: obraz(a, b, 3), h0: obraz(a, b, 2), h1: obraz(a, b, 2), smugi: obraz(Math.ceil(w / 8), Math.ceil(h / 8)), warstwa: obraz(a, b) }); pierwsza = true;
  }
  const PUSTE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); PUSTE.needsUpdate = true;
  /* miasto w obrazie odległości liczy się tak samo jak teren: chmury, mgiełka, cień chmur i smugi kończą się na jego ścianach */
  let miasto = null; function miastoT() { const m = L.miasto; if (!m) return; if (!miasto) { miasto = L.kawalkami(new THREE.Mesh(m.budynki.geometry, M.teren), m.budynki.userData.kawalki, k => !k.drobne); miasto.matrixAutoUpdate = false; scenaT.add(miasto); } miasto.visible = m.wl; }
  let byloKam = new V3();
  function klatka(gg, dt) {
    const J = JAKOSC[jakosc]; R.getDrawingBufferSize(rozm); celeNa(rozm.x, rozm.y); odswiezSylwetki();
    kamera.updateMatrixWorld(); PV.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    U.kam.value.copy(kamera.position); U.obrot.value.extractRotation(kamera.matrixWorld); const ty = Math.tan(kamera.fov * Math.PI / 360); U.tany.value.set(ty * kamera.aspect, ty); U.zlota.value = wl.zlota ? 1 : 0;
    if (gg.gramy) { U.wiatr.value.x += 6 * dt; U.wiatr.value.y += 2.5 * dt; }
    /* słońce na ekranie */
    sp.set(U.slonce.value.x, U.slonce.value.y, U.slonce.value.z, 0).applyMatrix4(PV); const przed = sp.w > .02, sx = przed ? sp.x / sp.w * .5 + .5 : .5, sy = przed ? sp.y / sp.w * .5 + .5 : .5;
    const poza = Math.max(0, Math.abs(sx - .5) - .5, Math.abs(sy - .5) - .5), jest = przed ? Math.max(0, 1 - poza * 2.2) : 0;
    if (kamera.position.distanceToSquared(byloKam) > 400 * 400) pierwsza = true; byloKam.copy(kamera.position);

    const stCel = R.getRenderTarget(), stAuto = R.autoClear, stKol = R.getClearColor(new THREE.Color()), stAlfa = R.getClearAlpha(), stCien = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setClearColor(0, 0);
    miastoT(); R.autoClear = true; R.setRenderTarget(cele.teren); R.render(scenaT, kamera); R.autoClear = false;
    if ((wl.smugi || wl.rozblyski) && jest > 0) {
      gg.samolot.obiekt.updateMatrixWorld(true); const wKok = gg.kokpit && !gg.stan.rozbity, model = !!gg.samolot.gotowy; let cos = false;
      for (const { o, k, kto } of sylwetki) { k.visible = kto === 'chmury' ? true : gg.stan.rozbity ? false : kto === 'kokpit' ? wKok && !!gg.samolot.kokpit3d : !wKok && (kto === 'model') === model; if (k.visible) { k.matrixWorld.copy(o.matrixWorld); cos = true; } }
      if (cos) R.render(scenaS, kamera);
    }
    R.autoClear = false;
    let calosc = PUSTE, przedT = PUSTE;
    if (wl.chmury) {
      const u = M.marsz.uniforms, z = M.zloz.uniforms; nrKl++; u.teren.value = cele.teren.texture; u.piks.value.set(1 / cele.a, 1 / cele.b); u.faza.value = nrKl * .7548777 % 1; u.drgnij.value.set((nrKl * .7548777 % 1 - .5) * .8, (nrKl * .5698403 % 1 - .5) * .8); u.rosnie.value = J.rosnie; u.krokMin.value = J.min; u.krokow.value = J.krokow;
      rysuj(M.marsz, cele.marsz); const nowy = ktory ? cele.h1 : cele.h0, stary = ktory ? cele.h0 : cele.h1; ktory ^= 1;
      z.nC.value = cele.marsz.textures[0]; z.nP.value = cele.marsz.textures[1]; z.nG.value = cele.marsz.textures[2]; z.sC.value = stary.textures[0]; z.sP.value = stary.textures[1]; z.poprz.value.copy(starePV); z.piks.value.copy(u.piks.value); z.dw.value.copy(U.wiatr.value).sub(staryWiatr); z.udzial.value = pierwsza ? 1 : J.udzial; z.ziarno.value = J.ziarno;
      rysuj(M.zloz, nowy); calosc = nowy.textures[0]; przedT = nowy.textures[1]; pierwsza = false;
    } else pierwsza = true;
    starePV.copy(PV); staryWiatr.copy(U.wiatr.value);
    const kol = wl.zlota ? [1, .60, .27] : [.95, .97, 1], moc = wl.smugi ? (wl.zlota ? .72 : .45) * jest : 0;
    if (moc > .003) { const u = M.smugi.uniforms; u.chm.value = calosc; u.teren.value = cele.teren.texture; u.sl2.value.set(sx, sy); u.jest.value = 1; u.aspekt.value = kamera.aspect; rysuj(M.smugi, cele.smugi); }
    const smT = moc > .003 ? cele.smugi.texture : PUSTE;
    { const u = M.warstwa.uniforms; u.przedT.value = przedT; u.teren.value = cele.teren.texture; u.smugiT.value = smT; u.saChmury.value = wl.chmury ? 1 : 0; u.moc.value = moc; u.kolSmug.value.fromArray(kol); u.odKam.value = gg.kokpit ? 12 : 40; if (wl.zlota || wl.chmury || moc > .003) rysuj(M.warstwa, cele.warstwa); }
    { const u = M.niebo.uniforms; u.chm.value = calosc; u.smugiT.value = smT; u.saChmury.value = wl.chmury ? 1 : 0; u.moc.value = moc; u.kolSmug.value.fromArray(kol); u.rozm.value.copy(rozm); }
    R.setRenderTarget(stCel); R.autoClear = stAuto; R.setClearColor(stKol, stAlfa); R.shadowMap.autoUpdate = stCien;
    /* mgiełka działa na wszystko dalej niż własny samolot (z kokpitu: dalej niż skrzydła) */
    if (nrMgly++ % 20 === 0) oplecWszystko();
    const od = gg.kokpit ? 12 : 40, n = kamera.near, f = kamera.far; mgla.mgT.value = cele.warstwa.texture; mgla.mgP.value.set(1 / rozm.x, 1 / rozm.y, wl.zlota || wl.chmury || moc > .003 ? ((f + n) / (f - n) - 2 * f * n / ((f - n) * od)) * .5 + .5 : 2);
    flara.visible = wl.rozblyski && jest > .5; if (flara.visible) { const u = M.flara.uniforms; u.chm.value = calosc; u.teren.value = cele.teren.texture; u.sl2.value.set(sx, sy); u.jest.value = wl.zlota ? 1 : .75; u.aspekt.value = kamera.aspect; u.saChmury.value = wl.chmury ? 1 : 0; }
  }

  /* ---------- mgiełka w materiałach świata ----------
     Dawniej na końcu cały ekran był przeliczany jeszcze raz. Teraz każda powierzchnia od razu dokłada na siebie to samo (obraz „warstwa”):
     wynik ten sam, jeden przebieg mniej. Własny samolot, szyby i niebo mgiełki nie dostają, tak jak przedtem. */
  const mgla = { mgT: { value: PUSTE }, mgP: { value: new V3(0, 0, 2) } }, zMgla = new Set(); let nrMgly = 0;
  function oplec(mat) {
    if (zMgla.has(mat) || mat.transparent || !mat.colorWrite || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshBasicMaterial)) return; zMgla.add(mat);
    const przed = mat.onBeforeCompile, klucz = mat.customProgramCacheKey.bind(mat);
    mat.onBeforeCompile = function (s, r) {
      przed.call(mat, s, r); Object.assign(s.uniforms, mgla);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', 'uniform sampler2D mgT; uniform vec3 mgP;\n#include <common>').replace('#include <dithering_fragment>', 'if(gl_FragCoord.z>mgP.z){ vec4 q=texture2D(mgT,gl_FragCoord.xy*mgP.xy); \n#ifdef TONE_MAPPING\n if(!FILM)\n#endif\n gl_FragColor.rgb=clamp(gl_FragColor.rgb,0.,1.); gl_FragColor.rgb=gl_FragColor.rgb*q.a+q.rgb; }\n#include <dithering_fragment>');
    };
    mat.customProgramCacheKey = () => klucz() + '|mgla'; mat.needsUpdate = true;
  }
  function oplecWszystko() {
    for (const x of L.powierzchnie?.nowe.values() || []) oplec(x);
    const idz = o => { if (o === gra.samolot.obiekt) return; if (o.isMesh) oplec(o.material); o.children.forEach(idz); }; idz(scena);
  }

  /* ---------- włączanie ---------- */
  let gotowe = false;
  function przygotuj() { if (gotowe) return; gotowe = true; wypiecz(); U.wiatr.value.copy(najlepszyWiatr()); zbudujMaterialy(); zbudujObiekty(); }
  function ustaw(co, tak) {
    if (tak) przygotuj(); wl[co] = tak; const cos = Object.values(wl).some(Boolean);
    if (co === 'zlota') { ustawSwiatlo(tak); pierwsza = true; gra.samolot.bezSzyby = tak; }
    if (co === 'chmury') { swiat.chmury.visible = !tak; pierwsza = true; }
    if (cos) { niebo.material = M.niebo; niebo.renderOrder = 9; } else { niebo.material = nieboStare; niebo.renderOrder = nieboKol; if (flara) flara.visible = false; mgla.mgP.value.z = 2; }
  }
  /* cztery przełączniki, jedno liczenie: robi je pierwszy włączony */
  const NAZWY = ['zlota', 'chmury', 'smugi', 'rozblyski'];
  for (const n of NAZWY) L.efekty.dodaj(n, { wlacz() { ustaw(n, true); }, wylacz() { ustaw(n, false); }, klatka(gg, dt) { if (NAZWY.find(x => wl[x]) === n) klatka(gg, dt); } });
  L.chmury = {
    /* ile słońca przepuszczają chmury nad punktem (0-1), z tej samej mapy, z której korzysta zasłona powietrza */
    slonceW(x, y, z) {
      if (!wl.chmury || !cienCPU) return 1; const S = U.slonce.value, t = Math.max(0, BAZA - y) / S.y, u = ((x + S.x * t - U.wiatr.value.x) / BOK * 512 - .5), v = ((z + S.z * t - U.wiatr.value.y) / BOK * 512 - .5), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const c = (p, q) => cienCPU[(((q % 512) + 512) % 512 * 512 + ((p % 512) + 512) % 512) * 4 + (wl.zlota ? 0 : 1)] / 255, k = (c(i, j) * (1 - a) + c(i + 1, j) * a) * (1 - b) + (c(i, j + 1) * (1 - a) + c(i + 1, j + 1) * a) * b; const sl = wl.zlota ? T.gladko(.04, .62, k) : T.gladko(.02, .75, k); return sl + (1 - sl) * T.gladko(BAZA - 200, BAZA + 700, y);
    },
    ustawSwiatlo, oplecWszystko, oplecione: zMgla, get jakosc() { return jakosc; }, JAKOSC, wl, U, M, cele,
    ustawJakosc(j) { if (!JAKOSC[j]) return; jakosc = j; try { localStorage.setItem(KLUCZ, j); } catch { /* tryb prywatny */ } const s = document.getElementById('jakosc-chmur'); if (s) s.value = j; },
  };
  const wybor = document.getElementById('jakosc-chmur'); if (wybor) { wybor.value = jakosc; wybor.onchange = () => { L.chmury.ustawJakosc(wybor.value); wybor.blur(); }; }
})();
