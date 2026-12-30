/* EFEKT: szum proceduralny. Zmienia tylko KOLOR dużych powierzchni: teren, pas, płyta, farba, woda, terminal (i stare hangary).
   Jedna bezszwowa tekstura szumu powstaje w kodzie przy starcie. Shader czyta ją w kilku skalach, każdą pod innym kątem
   i z innym okresem, więc wzór się nie powtarza, a mipmapy same wygaszają drobną fakturę w oddali.
   Oryginalne materiały zostają nietknięte: przełącznik podmienia całe materiały i oddaje stare.
   Pola "norm" to wypukłości dla efektu „Normal mapy” (js/efekty/normalne.js): korzystają z tych samych plam, rys i szpar,
   które rysuje szum, więc światło i kolor pasują do siebie. Bez tego efektu nie ma ich w shaderze wcale. */
(function () {
  const L = globalThis.LOT, T = L.teren, m = L.materialy, B = 512;

  /* ---------- tekstura: R i G chmurki, B drobne ziarno, A żyłki; każdy kanał ma średnią 0,5 i odchylenie 0,17 ---------- */
  let wysokosci;   /* te same kanały jako liczby, potrzebne do normalnych */
  function tekstura() {
    const dane = new Uint8Array(B * B * 4), suma = new Float32Array(B * B); wysokosci = [];
    const warstwa = (F, ziarno, waga, zylki) => {   /* okresowy szum gradientowy, F komórek na bok */
      const gx = new Float32Array(F * F), gy = new Float32Array(F * F);
      for (let i = 0; i < F * F; i++) { const k = T.los(i, ziarno) * 2 * Math.PI; gx[i] = Math.cos(k); gy[i] = Math.sin(k); }
      const os = Array.from({ length: B }, (_, i) => { const p = (i + .5) * F / B, a = Math.floor(p), f = p - a; return [a % F, (a + 1) % F, f, f * f * f * (f * (f * 6 - 15) + 10)]; });
      for (let y = 0; y < B; y++) { const [y0, y1, fy, v] = os[y]; for (let x = 0; x < B; x++) {
        const [x0, x1, fx, u] = os[x], a = y0 * F + x0, b = y0 * F + x1, c = y1 * F + x0, d = y1 * F + x1;
        const A = gx[a] * fx + gy[a] * fy, D = gx[b] * (fx - 1) + gy[b] * fy, C = gx[c] * fx + gy[c] * (fy - 1), E = gx[d] * (fx - 1) + gy[d] * (fy - 1);
        const s = A + (D - A) * u + (C - A) * v + (A - D - C + E) * u * v;
        suma[y * B + x] += waga * (zylki ? -Math.abs(s) : s);
      } }
    };
    [[4, 6, .55], [4, 6, .55], [48, 3, .8], [5, 5, .6, 1]].forEach(([F, ile, zanik, zylki], kanal) => {
      suma.fill(0); for (let o = 0, w = 1; o < ile; o++, w *= zanik) warstwa(F << o, 100 + kanal * 20 + o, w, zylki);
      let s = 0, k = 0; for (const v of suma) s += v; s /= suma.length; for (const v of suma) k += (v - s) ** 2; k = Math.sqrt(k / suma.length); wysokosci[kanal] = suma.map(v => (v - s) / k);
      for (let i = 0; i < suma.length; i++) dane[i * 4 + kanal] = Math.max(0, Math.min(255, Math.round(255 * (.5 + .17 * (suma[i] - s) / k))));
    });
    const t = new THREE.DataTexture(dane, B, B, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  /* ---------- shadery ---------- */
  const kol = h => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map(v => v.toFixed(5)).join()})`; };
  const obrot = st => { const a = st * Math.PI / 180, c = Math.cos(a).toFixed(5), s = Math.sin(a).toFixed(5); return `mat2(${c},${s},-${s},${c})`; };
  /* próbka szumu: okres w metrach i kąt */
  const pr = (okres, kat, p = 'P.xz') => `texture2D(szumT,${obrot(kat)}*(${p})/${okres.toFixed(2)})`;
  const prG = (okres, kat) => { const M = `${obrot(kat)}*`, o = okres.toFixed(2); return `textureGrad(szumT,${M}P.xz/${o},${M}px/${o},${M}pz/${o})`; };
  const WSPOLNE = `uniform float szW,noW; uniform sampler2D szumT; varying vec3 P; varying vec3 Nn;
float los2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
/* skala znika między odległościami a i b, zanim jej okres zmaleje na ekranie do widocznej kratki */
float dyst;
vec4 zgas(vec4 n,float a,float b){ return mix(n,vec4(.5),clamp((dyst-a)/(b-a),0.,1.)); }
/* kreska o szerokości w (metry) co "co" metrów; w oddali blednie zamiast migotać */
float fuga(float x,float co,float w){ float f=max(fwidth(x),.0001), d=abs(fract(x/co+.5)-.5)*co, s=max(w,f); return (1.-smoothstep(s*.5,s*.5+f,d))*min(1.,w/f)*(1.-smoothstep(co*.15,co*.5,f)); }
/* 1 w środku pola o boku "co", łagodnie do 0 na jego krawędzi i w oddali: bez schodków między polami */
float pole(float x,float co){ float f=max(fwidth(x),.0001); return clamp((.5-abs(fract(x/co)-.5))*co/(1.5*f),0.,1.)*(1.-smoothstep(co*.12,co*.45,f)); }
`;
  /* pochyl = nachylenie powierzchni w świecie gry, dodawane na końcu do normalnej.
     normT: RG = nachylenie chmurek z ziarnem, BA = nachylenie żyłek (rys) */
  const NORM = `uniform sampler2D normT; uniform float czas; vec3 pochyl;
/* rowek o szerokości w (metry) co "co" metrów: nachylenie zboczy; w oddali znika */
float rowek(float x,float co,float w){ float f=max(fwidth(x),.0001), g=max(w,f), s=(fract(x/co+.5)-.5)*co/g; return 3.*s*exp(-2.5*s*s)*min(1.,w/f)*(1.-smoothstep(co*.02,co*.09,f)); }
/* próg (krawędź łaty) w miejscu 0 */
float prog(float x,float w){ float f=max(fwidth(x),.0001), s=x/max(w,f); return exp(-2.5*s*s)*min(1.,w/f); }
float bliskosc(float a,float b){ return 1.-smoothstep(a,b,dyst); }
`;
  /* próbka normalnych pod tym samym kątem i z tym samym okresem co szum; wynik w osiach świata x, z */
  const prN = (okres, kat, waga) => { const M = obrot(kat), o = okres.toFixed(2); return `{ vec4 q=textureGrad(normT,${M}*P.xz/${o},${M}*px/${o},${M}*pz/${o})*2.0078740-1.; pochyl.xz+=(${waga})*${M}; }`; };
  /* ślady opon w strefach przyziemienia: dwa pasma kół, smugi wzdłuż pasa */
  const GUMA = `float guma(vec4 dr,vec2 px,vec2 pz){
 float z=abs(P.z), strefa=smoothstep(1330.,1180.,z)*smoothstep(560.,960.,z); if(strefa<=0.||P.x>24.||P.x<-24.) return 0.;
 float x=abs(P.x), sl=exp(-pow((x-3.6)/2.1,2.))+.35*exp(-pow(x/7.5,2.));
 vec2 m1=1./vec2(9.7,410.), m2=1./vec2(2.9,173.); float s1=textureGrad(szumT,P.xz*m1,px*m1,pz*m1).r, s2=textureGrad(szumT,P.xz*m2+vec2(.37,0.),px*m2,pz*m2).g;
 return clamp(strefa*sl*smoothstep(.22,.78,s1*.5+s2*.5+(dr.r-.5)*.25)*1.25,0.,1.)*step(x,24.);
}
`;
  const SHADERY = {
    teren: { atrybut: 1, przed: 'varying vec2 vLas; varying vec4 vDuze;', kod: `
 vec4 a=vDuze, b=${pr(1130, 63)}, c=${pr(171, 38)}, d=vec4(.5), e=vec4(.5);
 /* drobne skale czytamy tylko w promieniu, w którym je widać */
 vec2 px=dFdx(P.xz), pz=dFdy(P.xz);
 if(dyst<480.){ d=zgas(${prG(23.3, 81)},130.,480.); if(dyst<75.) e=zgas(${prG(3.7, 9)},18.,75.); }
 vec2 ur=vec2(dot(P.xz,vec2(.83,.56))/310.,P.y/97.+dot(P.xz,vec2(-.56,.83))/690.), urx=dFdx(ur), ury=dFdy(ur);
 c=zgas(c,600.,2400.);
 float h=P.y, stok=1.-normalize(Nn).y, duze=a.r-.5, sr=b.r-.5, ma=c.r-.5;
 float drobne=(d.b-.5)*.6+(e.r-.5)*.6+(e.b-.5)*1.1+(e.a-.5)*.3;
 /* trawa: łąki, suchsze i soczystsze plamy, kępy, źdźbła */
 float wS=0.,wN=0.,wP=0.;
 vec3 k=mix(${kol(0x6b8741)},${kol(0x959a5c)},smoothstep(.3,.75,vLas.y+sr*.55+ma*.25));
 k=mix(k,${kol(0xa39a62)},.55*smoothstep(.52,.86,a.g*.45+b.g*.4+c.g*.25));
 k=mix(k,${kol(0x54753a)},.55*smoothstep(.56,.84,b.a*.45+c.g*.35+a.r*.25));
 k=mix(k,${kol(0x7d6c4c)},.5*smoothstep(.70,.86,c.a*.55+d.g*.45));
 k*=1.+duze*.22+sr*.22+ma*.30+(d.r-.5)*.30+drobne*.55;
 /* las: ciemniejsze runo z nieregularnym brzegiem */
 vec3 l=mix(${kol(0x3b5a30)},${kol(0x4b6236)},smoothstep(.3,.7,b.g))*(1.+ma*.45+(d.g-.5)*.40+drobne*.45);
 k=mix(k,l,smoothstep(.46,.55,vLas.x+sr*.34+ma*.16));
 /* skałę, śnieg i piach liczymy tylko tam, gdzie mogą wystąpić */
 if(h>330.||stok>.035){
 vec4 r=textureGrad(szumT,ur,urx,ury);
 /* skała: na stromych stokach i wysoko, warstwy i żyłki */
 vec3 s=mix(${kol(0x6d675f)},${kol(0x8b8378)},smoothstep(.3,.72,r.r*.6+b.r*.4));
 s=mix(s,${kol(0x5f6a4c)},.5*smoothstep(.55,.75,c.g*.6+b.g*.4)*(1.-smoothstep(650.,900.,h)));
 s*=1.+(r.a-.5)*.55+(c.a-.5)*.35+(d.a-.5)*.35+drobne*.45;
 float gs=smoothstep(.10,.165,stok+sr*.07+ma*.05+(d.r-.5)*.02), gw=smoothstep(560.,720.,h+sr*260.+ma*110.+(d.r-.5)*30.);
 wS=max(gs,gw); k=mix(k,s,wS);
 /* śnieg: niżej w zagłębieniach, na stromiznach prześwituje skała */
 float hs=h+duze*160.+sr*230.+ma*120.+(r.a-.5)*90.+(d.r-.5)*30.-smoothstep(.22,.5,stok)*260.;
 vec3 n=mix(${kol(0xe2e9f0)},${kol(0xf7f8f9)},smoothstep(.3,.7,b.g*.5+c.r*.5))*(1.+(d.r-.5)*.07+drobne*.06);
 wN=smoothstep(835.,905.,hs); k=mix(k,n,wN); }
 /* brzeg: suchy piach, niżej mokry */
 if(h<-1.){ float hb=h+sr*3.+ma*2.2+(d.r-.5)*.8;
 vec3 pi=mix(${kol(0xb9aa7c)},${kol(0xa39468)},smoothstep(.35,.7,c.g))*(1.+(d.r-.5)*.2+drobne*.35);
 pi*=mix(.62,1.,smoothstep(-11.6,-9.6,hb));
 wP=1.-smoothstep(-7.4,-5.4,hb); k=mix(k,pi,wP); }
 diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 mrS=mix(.97-clamp(drobne,-.3,.3)*.06,.88+(c.a-.5)*.10,wS); mrS=mix(mrS,mix(.60+(d.r-.5)*.18,.26,smoothstep(.62,.80,b.a*.5+c.g*.5)),wN); mrS=mix(mrS,mix(.34,.95,smoothstep(-11.4,-9.2,h+(c.r-.5)*3.)),wP);
#endif
`, norm: `
 wS*=1.-wN;
 /* kępy i nierówności do 260 m, źdźbła i ziarno do 55 m; skała ostrzej (żyłki), śnieg i piach łagodnie */
 if(dyst<260.){
  float f=bliskosc(70.,260.), mk=mix(mix(mix(.50,.50,wS),.11,wN),.24,wP);
  ${prN(23.3, 81, 'f*(q.xy*mk+q.zw*wS*.32)')}
  if(dyst<55.){ f=bliskosc(14.,55.); mk=mix(mix(mix(.74,.45,wS),.10,wN),.30,wP); ${prN(3.7, 9, 'f*(q.xy*mk+q.zw*wS*.25)')} }
 }
 /* warstwy skalne i zaspy widać z daleka */
 if(wS+wN>.02&&dyst<4000.){
  vec4 q=textureGrad(normT,ur,urx,ury)*2.0078740-1.; vec2 g=(q.xy*(wS*.42+wN*.15)+q.zw*wS*.34)*bliskosc(1500.,4000.);
  pochyl+=g.x*vec3(.83,0.,.56)+g.y*vec3(-.14,.99,.21);
 }` },

    asfalt: { przed: GUMA, kod: `
 vec4 a=${pr(610, 23)}, b=${pr(67, 71)}, c=vec4(.5), d=vec4(.5);
 vec2 px=dFdx(P.xz), pz=dFdy(P.xz); b=zgas(b,900.,2500.); if(dyst<220.){ c=zgas(${prG(9.1, 37)},60.,220.); if(dyst<32.) d=zgas(${prG(1.37, 12)},9.,32.); }
 vec3 k=diffuseColor.rgb;
 bool pas=abs(P.x)<27.; vec2 uk=pas?P.xz:(abs(abs(P.z)-1300.)<12.&&P.x<148.?P.zx:P.xz-vec2(160.,0.));
 /* pasy układania i prostokątne łaty */
 float tor=floor(uk.x/7.5+.5), dlug=floor((uk.y+los2(vec2(tor,3.))*427.)/61.);
 k*=1.+(los2(vec2(tor,dlug))-.5)*.16*pole(uk.x+3.75,7.5)*pole(uk.y+los2(vec2(tor,3.))*427.,61.);
 vec2 kom=vec2(floor(uk.x/7.5+.5),floor(uk.y/37.)), w=vec2(fract(uk.x/7.5+.5)*7.5,fract(uk.y/37.)*37.);
 float los=los2(kom+17.), od=3.+20.*los2(kom+5.), dl=4.+9.*los2(kom+9.), fy=max(fwidth(uk.y),.02);
 float lata=step(.86,los)*smoothstep(od-fy,od+fy,w.y)*(1.-smoothstep(od+dl-fy,od+dl+fy,w.y));
 k*=1.-lata*pole(uk.x+3.75,7.5)*(.10+.20*los2(kom+2.));
 k*=1.-.30*fuga(uk.x+3.75,7.5,.07);
 /* wypłowiałe i ciemne plamy, spękania, kruszywo */
 k=mix(k,k*vec3(1.30,1.27,1.20),smoothstep(.45,.8,a.r*.5+b.r*.5));
 k*=1.+(a.g-.5)*.30+(b.g-.5)*.36+(c.r-.5)*.26+(d.b-.5)*.55+(d.r-.5)*.22;
 k*=1.-.35*smoothstep(.76,.86,c.a)*smoothstep(.5,.68,b.a);
 k*=1.-.35*smoothstep(.72,.9,b.r*.45+c.g*.55);
 float gu=pas?guma(b,px,pz):0.; k=mix(k,${kol(0x17181a)},gu*.80);
 diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 { float ol=smoothstep(.72,.9,b.r*.45+c.g*.55), mok=smoothstep(.665,.79,a.g*.34+b.a*.40+c.r*.26); mrS=.92+(c.r-.5)*.10+(d.r-.5)*.08-lata*.07; mrS=mix(mrS,.46,ol*.8); mrS=mix(mrS,.62,min(1.,gu*1.2)); mrS=mix(mrS,.30,mok); mrMokro=mok; }
#endif
`, norm: `
 if(dyst<140.){
  float f=bliskosc(35.,140.), kr=clamp((c.a-.76)*10.,0.,1.), rysa=kr*(1.-kr)*6.*smoothstep(.5,.68,b.a);
  /* spękania dokładnie tam, gdzie rysuje je szum */
  ${prN(9.1, 37, 'f*(q.xy*.10-q.zw*rysa*1.1)')}
  if(dyst<32.){ f=bliskosc(9.,32.); ${prN(1.37, 12, 'f*q.xy*.62')} }
  /* łączenia pasów układania i krawędzie łat, w układzie danej drogi */
  vec2 g=vec2(rowek(uk.x+3.75,7.5,.05)*.55,0.);
  if(los>.86){ g.y+=(prog(w.y-od,.05)-prog(w.y-od-dl,.05))*.5*pole(uk.x+3.75,7.5); }
  pochyl+=f*(uk.x==P.z?vec3(g.y,0.,g.x):vec3(g.x,0.,g.y))*bliskosc(60.,140.);
 }` },

    farba: { przed: GUMA, kod: `
 vec4 b=${pr(41, 71)}, c=vec4(.5), d=vec4(.5); vec2 px=dFdx(P.xz), pz=dFdy(P.xz);
 if(dyst<220.){ c=zgas(${prG(5.3, 37)},60.,220.); if(dyst<32.) d=zgas(${prG(1.37, 12)},9.,32.); }
 vec3 k=mix(diffuseColor.rgb,${kol(0xc9c5b4)},smoothstep(.3,.8,b.r))*(1.+(b.g-.5)*.18+(c.g-.5)*.16+(d.r-.5)*.12);
 /* starte miejsca odsłaniają asfalt, ale znak zostaje czytelny */
 float st=.70*smoothstep(.60,.74,c.r*.40+d.b*.22+d.r*.16+b.a*.26);
 k=mix(k,${kol(0x4a4c4d)},st);
 if(abs(P.x)<27.) k=mix(k,${kol(0x2a2b2c)},guma(b,px,pz)*.62);
 diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 mrS=mix(.54+(c.r-.5)*.16+(d.r-.5)*.10,.90,st);
#endif
`, uv: 1, norm: `
 if(dyst<60.){
  float f=bliskosc(9.,32.);
  if(dyst<32.) ${prN(1.37, 12, 'f*q.xy*(.34+.28*st)')}
  /* grubość farby: ścięta krawędź 2 cm dookoła znaku, znika tam, gdzie farba jest starta */
  vec2 bok=(abs(px)+abs(pz))/max(abs(dFdx(uvF))+abs(dFdy(uvF)),vec2(1e-6)), od=min(uvF,1.-uvF)*bok, piks=max(abs(px)+abs(pz),vec2(.0001));
  vec2 kr=exp(-od/max(vec2(.02),piks))*min(vec2(1.),.02/piks)*.75*(1.-st);
  pochyl.x+=(uvF.x<.5?1.:-1.)*kr.x; pochyl.z+=(uvF.y>.5?1.:-1.)*kr.y;
 }` },

    beton: { kod: `
 vec4 a=${pr(530, 29)}, b=${pr(59, 67)}, c=vec4(.5), d=vec4(.5); vec2 px=dFdx(P.xz), pz=dFdy(P.xz);
 b=zgas(b,900.,2500.); if(dyst<220.){ c=zgas(${prG(8.3, 41)},60.,220.); if(dyst<30.) d=zgas(${prG(1.21, 13)},8.,30.); }
 vec3 k=diffuseColor.rgb; vec2 u=P.xz-vec2(169.,-340.), pl=floor(u/7.5);
 float t=los2(pl+3.), t2=los2(pl+41.), rowno=pole(u.x,7.5)*pole(u.y,7.5);
 k*=1.+rowno*((t-.5)*.20+step(.95,t2)*.16-step(t2,.04)*.14);
 k*=mix(vec3(1.),vec3(1.03,1.,.94),smoothstep(.35,.7,b.g));
 k*=1.+(a.r-.5)*.26+(b.r-.5)*.30+(c.r-.5)*.20+(d.b-.5)*.26+(d.r-.5)*.14;
 /* plamy oleju i zacieki, rysy */
 k=mix(k,k*vec3(.50,.48,.45),.75*smoothstep(.66,.80,b.a*.35+c.g*.65)*smoothstep(.42,.62,a.g*.5+b.g*.5));
 k*=1.-.28*smoothstep(.78,.88,c.a)*smoothstep(.55,.7,b.r);
 k*=1.-.45*max(fuga(u.x,7.5,.08),fuga(u.y,7.5,.08));
 diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 { float ol=smoothstep(.66,.80,b.a*.35+c.g*.65)*smoothstep(.42,.62,a.g*.5+b.g*.5), mok=smoothstep(.67,.80,a.r*.34+b.g*.38+c.a*.28); mrS=.88+(c.r-.5)*.12+(t-.5)*.08*rowno; mrS=mix(mrS,.38,ol); mrS=mix(mrS,.30,mok); mrMokro=mok; }
#endif
`, norm: `
 if(dyst<220.){
  float f=bliskosc(60.,220.), kr=clamp((c.a-.78)*10.,0.,1.), rysa=kr*(1.-kr)*6.*smoothstep(.55,.7,b.r);
  /* każda płyta leży minimalnie inaczej, szpary są wgłębione */
  pochyl.xz+=f*((vec2(t,t2)-.5)*.05*rowno+vec2(rowek(u.x,7.5,.06),rowek(u.y,7.5,.06))*.6);
  if(dyst<90.){ f=bliskosc(25.,90.); ${prN(8.3, 41, 'f*(q.xy*.10-q.zw*rysa*.9)')} }
  if(dyst<30.){ f=bliskosc(8.,30.); ${prN(1.21, 13, 'f*q.xy*.30')} }
 }` },

    woda: { kod: `
 vec4 a=${pr(9100, 21)}, b=${pr(1370, 66)}, c=${pr(143, 35)}, d=vec4(.5); vec2 px=dFdx(P.xz), pz=dFdy(P.xz);
 c=zgas(c,1200.,4500.); if(dyst<420.) d=zgas(${prG(17.9, 77)},120.,420.);
 vec3 k=mix(diffuseColor.rgb*vec3(.78,.86,.92),diffuseColor.rgb*vec3(1.12,1.20,1.12),smoothstep(.25,.75,a.r*.55+b.r*.45));
 k*=1.+(b.g-.5)*.20+(c.r-.5)*.16+(d.r-.5)*.14; diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 mrS=mix(.13,.30,smoothstep(150.,1600.,dyst))+smoothstep(.40,.72,b.g*.6+c.r*.4)*.13;
#endif
`, norm: `
 /* dwie warstwy drobnych fal płynące w różne strony: kilka metrów i kilkadziesiąt centymetrów */
 if(dyst<900.){
  float f=bliskosc(200.,900.);
  ${prN(31, 52, 'f*q.xy*.26').replace('*P.xz/', '*(P.xz+czas*vec2(1.1,.5))/')}
  if(dyst<160.){ f=bliskosc(40.,160.); ${prN(6.7, 14, 'f*q.xy*.30').replace('*P.xz/', '*(P.xz-czas*vec2(.35,.6))/')} }
 }` },

    sciana: { kod: `
 vec2 u=vec2(P.x+P.z,P.y); vec4 a=${pr(97, 25, 'u')}, c=${pr(7.9, 61, 'u')}, z=texture2D(szumT,vec2(u.x/13.,u.y/83.));
 vec3 k=diffuseColor.rgb*(1.+(a.r-.5)*.16+(c.r-.5)*.12+(c.b-.5)*.08);
 k*=1.-.20*smoothstep(.5,.8,z.g)*smoothstep(0.,14.,P.y);
 k=mix(k,k*vec3(.74,.71,.64),smoothstep(2.6,0.,P.y+(c.g-.5)*3.)); diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 mrS=.86+(c.r-.5)*.14;
#endif
`, norm: `
 if(dyst<250.){
  /* tynk i łączenia płyt co 6 m w poziomie i 3,5 m w pionie */
  vec3 bok=vec3(1.,0.,1.)-Nn*dot(Nn,vec3(1.,0.,1.)); vec2 g=vec2(rowek(u.x,6.,.05),rowek(u.y,3.5,.05))*.45*bliskosc(80.,250.);
  if(dyst<60.) g+=(textureGrad(normT,u/2.3,dFdx(u)/2.3,dFdy(u)/2.3).xy*2.0078740-1.)*.22*bliskosc(15.,60.);
  pochyl+=(bok*g.x+vec3(0.,1.,0.)*g.y)*step(abs(Nn.y),.5);
 }` },

    blacha: { kod: `
 vec4 a=${pr(83, 25)}, c=${pr(9.7, 61)}; vec3 k=diffuseColor.rgb*(1.+(a.r-.5)*.24+(c.r-.5)*.16+(c.b-.5)*.10);
 k=mix(k,k*vec3(1.05,.92,.80),.6*smoothstep(.58,.78,a.g*.5+c.g*.5)); diffuseColor.rgb=max(k,0.);
#ifdef MROUGH
 mrS=mix(.48+(c.r-.5)*.24,.88,smoothstep(.58,.78,a.g*.5+c.g*.5));
#endif
`, norm: `
 /* blacha trapezowa: garby co 40 cm */
 { float f=fwidth(P.x); pochyl.x+=sin(P.x*15.708)*.42*(1.-smoothstep(.05,.16,f))*step(.02,Nn.y); }` },

    okna: { kod: `
 vec2 u=vec2(P.x+P.z,P.y); vec4 a=${pr(61, 25, 'u')}; float szyba=los2(floor(vec2(u.x/3.,u.y/4.)+.01)), f=1.-smoothstep(.6,2.5,fwidth(u.x));
 diffuseColor.rgb*=1.+(a.r-.5)*.35+(szyba-.5)*.35*f;
#ifdef MROUGH
 mrS=.09+(szyba-.5)*.05*f+smoothstep(.5,.8,a.g)*.12;
#endif
` },
  };

  /* szW i noW: czy działa szum i czy działają normal mapy. Gdy szum jest wyłączony, wraca dawny kolor, a gdy oba, powierzchnia wygląda jak bez efektów */
  const WAGI = { szW: { value: 0 }, noW: { value: 0 } };
  function material(nazwa) {
    const S = SHADERY[nazwa], n = m[nazwa].clone(), N = S.norm, uv = N && S.uv; n.name = 'szum: ' + nazwa;
    n.onBeforeCompile = s => {
      s.uniforms.szumT = { value: tex }; Object.assign(s.uniforms, WAGI); if (N) { s.uniforms.normT = P.normT; s.uniforms.czas = P.czas; }
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 P; varying vec3 Nn;${S.atrybut ? ' uniform sampler2D szumT; attribute vec2 lasLaka; varying vec2 vLas; varying vec4 vDuze;' : ''}${uv ? ' varying vec2 uvF;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n P=(modelMatrix*vec4(transformed,1.)).xyz; Nn=normal;${S.atrybut ? ` vLas=lasLaka; vDuze=textureLod(szumT,${obrot(17)}*P.xz/7300.,2.5);` : ''}${uv ? ' uvF=uv;' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#define LK_BEZMETALU\n' + (nazwa === 'teren' ? '#define LK_MAT\n' : '') + '#include <common>\n' + WSPOLNE + (S.przed || '') + (N ? NORM : '') + (uv ? 'varying vec2 uvF;\n' : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>\n${N ? 'pochyl=vec3(0.); ' : ''}if(${N ? 'szW+noW' : 'szW'}>.5){ dyst=distance(cameraPosition,P); vec3 dawny=diffuseColor.rgb;${S.kod}${N ? `if(noW>.5){${S.norm}\n}` : ''} if(szW<.5) diffuseColor.rgb=dawny;\n}`);
      if (N) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 /* kierunek słońca z oświetlenia sceny. Na stoku odwróconym od słońca i przy słońcu tuż nad horyzontem garby słabną,
    inaczej każdy łapałby ostre światło, choć zasłaniają go sąsiednie */
 #if NUM_DIR_LIGHTS > 0
 pochyl*=mix(.15,1.,smoothstep(0.,.45,dot(normal,directionalLights[0].direction)));
 #endif
 #ifdef MROUGH
 pochyl*=1.-.85*mrMokro*mrWl; /* w mokrym zagłębieniu woda wyrównuje ziarno */
 #endif
 normal=normalize(normal-mat3(viewMatrix)*pochyl);`);
    };
    n.customProgramCacheKey = () => 'szum-' + nazwa; return n;
  }

  /* te same mapy lasu i łąk, z których powstały stare kolory wierzchołków; brzegi poszarpie dopiero shader */
  function opiszTeren(teren) {
    for (const s of teren.children) {
      const p = s.geometry.attributes.position, t = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        t[i * 2] = T.warstwy(x / 900 + 70, z / 900 + 31, 2) * T.gladko(200, 600, Math.max(Math.abs(x), Math.abs(z) - 6000)); t[i * 2 + 1] = T.szum(x / 420, z / 420);
      }
      s.geometry.setAttribute('lasLaka', new THREE.BufferAttribute(t, 2));
    }
  }

  const gra = L.gra, tex = tekstura(), siatki = [];
  const P = L.powierzchnie = { tex, BOK: B, wysokosci, normT: { value: null }, czas: { value: 0 }, szum: false, norm: false, ustaw, material };
  const nowe = new Map(Object.keys(SHADERY).map(n => [m[n], material(n)])); P.nowe = nowe;
  opiszTeren(gra.swiat.teren);
  for (const o of [gra.swiat.teren, gra.swiat.woda, gra.swiat.lotnisko]) o.traverse(s => { if (s.isMesh && nowe.has(s.material)) siatki.push([s, s.material]); });
  /* najpierw to, co leży na wierzchu (farba, asfalt, płyta), na końcu teren i woda: karta nie liczy szumu, którego nie widać.
     Obraz jest ten sam, bo o tym, co jest wyżej, decyduje głębia i polygonOffset. Niebo ma -10 i nadal rysuje się pierwsze. */
  const KOLEJNOSC = new Map([[m.farba, -5], [m.asfalt, -4], [m.beton, -3], [m.teren, 4], [m.woda, 5]]);
  const dane = siatki.map(([s, stary]) => ({ s, stary, nowy: nowe.get(stary), kolStara: s.renderOrder, kolNowa: KOLEJNOSC.get(stary) ?? s.renderOrder }));
  for (const d of dane) d.s.material = d.nowy;
  function ustaw(co, tak) {
    P[co] = tak; WAGI.szW.value = P.szum ? 1 : 0; WAGI.noW.value = P.norm ? 1 : 0; const ma = P.szum || P.norm;
    for (const d of dane) {
      d.s.renderOrder = ma ? d.kolNowa : d.kolStara;
    }
  }

  /* TEREN W KILKU WERSJACH: ten sam materiał, ale kawałek dostaje shader bez tego, co i tak wyszłoby w nim zero. Dalej niż 480 m nie ma
     źdźbeł i drobnych wypukłości, dalej niż 4 km średnich plam, poza zasięgiem map nie ma cieni, a na płaskim nie ma skał, śniegu,
     plaży i połysku. Obraz jest ten sam, pracy dużo mniej. */
  const blisko = gra.swiat.teren.children[0];
  const BEZ = {
    cieni: ['if(mcWl>.5) directLight.color *= mcCien( -vViewPosition, nonPerturbedNormal );', /directLight\.color\*=\(receiveShadow[^;]*;/, /\{ float aoZ=0\.; vec2 u=\(aoM[\s\S]*?#endif\n \}/],
    zdzbel: ['if(dyst<480.)', 'if(dyst<260.)'], plam: ['if(wS+wN>.02&&dyst<4000.)', /c=texture2D\(szumT,[^;]*?\/171\.00\)/],
    skal: ['if(h>330.||stok>.035)', 'if(h<-1.)', 'if(wS+wN>.02&&dyst<4000.)', 'if(mrWl*mrNiebo>0.&&material.roughness<.86)'],
  };
  const KLASY = [[], ['cieni'], ['cieni', 'zdzbel'], ['cieni', 'zdzbel', 'plam']].flatMap(k => [k, [...k, 'skal']]);
  /* cień albo zaciemnienie sięga tego kawałka: wtedy zostaje komplet */
  const zCieniem = k => !!(L.cienie?.wl && L.cienie.siega(k) || L.ao?.wl && L.ao.siega(k));
  let klasy = null;
  const klasa = (k, p) => {
    if (k.nr !== gra.renderer.info.render.frame) {
      k.nr = gra.renderer.info.render.frame; const d = Math.hypot(Math.max(k.min.x - p.x, 0, p.x - k.max.x), Math.max(k.min.y - p.y, 0, p.y - k.max.y), Math.max(k.min.z - p.z, 0, p.z - k.max.z));
      k.kl = (d <= 142 || zCieniem(k) ? 0 : d <= 480 ? 1 : d <= 4000 ? 2 : 3) * 2 + (k.plaski ? 1 : 0);
    }
    return k.kl;
  };
  function odchudzony(mat, i) {
    const n = mat.clone(), ciecia = KLASY[i].flatMap(b => BEZ[b]).map(c => typeof c === 'string' ? new RegExp(c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g') : c); n.name = mat.name + ' bez: ' + KLASY[i].join(', ');
    n.onBeforeCompile = (s, r) => { mat.onBeforeCompile(s, r); for (const c of ciecia) s.fragmentShader = s.fragmentShader.replace(c, t => t.startsWith('if(mcWl') ? '' : t.startsWith('if') ? 'if(false)' : t.startsWith('c=') ? 'c=vec4(.5)' : ''); };
    n.customProgramCacheKey = () => mat.customProgramCacheKey() + '|bez-' + KLASY[i]; for (const e of [L.cienie, L.roughness, L.ao, L.chmury, L.hdri]) e?.oplecione[e.oplecione.set ? 'set' : 'add'](n, 'teren'); return n;
  }
  P.teren = () => {
    if (document.readyState === 'loading') return;   /* dopiero gdy wszystkie efekty dołożyły swoje do materiału */
    if (!klasy) {
      const k = blisko.userData.kawalki; klasy = KLASY.map((_, i) => { if (!i) return { s: blisko }; const s = new THREE.Mesh(blisko.geometry, blisko.material); s.receiveShadow = true; s.name = 'teren: ' + KLASY[i]; blisko.parent.add(s); return { s, pary: new Map() }; });
      klasy.forEach(({ s }, i) => L.kawalkami(s, k, (q, p) => klasa(q, p) === i));
    }
    klasy.forEach(({ s, pary }, i) => {
      if (!i) return; const m = blisko.material; s.renderOrder = blisko.renderOrder + i / 1000; if (!pary.has(m)) pary.set(m, { m: odchudzony(m, i), v: m.version });
      const d = pary.get(m); s.material = d.m; if (d.v !== m.version) { d.v = m.version; d.m.needsUpdate = true; }
    });
  };
  L.efekty.dodaj('szum', { wlacz() { ustaw('szum', true); }, wylacz() { ustaw('szum', false); } });
})();
