/* EFEKT „Filmowe kolory”: ostatni krok każdego piksela, w tym samym shaderze, który go narysował. Nie ma dodatkowego obrazu ani przebiegu,
   więc jest tani, a wygładzanie krawędzi zostaje bez zmian. Kolejność: mgiełka na jeszcze nieobciętym obrazie, krzywa, barwy, winieta, ziarno.
   Three.js sam podaje toneMappingExposure każdemu materiałowi rysowanemu na ekran, a nigdy przy rysowaniu do pomocniczych obrazów.
   Jest w nim zapisane wszystko naraz: 0 = wyłączone, inaczej ziarno klatki, pora i odwrotności wysokości i szerokości ekranu, żeby shader nie musiał dzielić (razem 24 bity).
   Dlatego przełącznik zmienia jedną liczbę i niczego nie buduje. Ekrany w kokpicie mają toneMapped: false, napisy są nietknięte. */
(function () {
  const L = globalThis.LOT, C = THREE.ShaderChunk;
  C.tonemapping_fragment = '';
  C.tonemapping_pars_fragment = `uniform float toneMappingExposure;
#define FILM (toneMappingExposure>.5)
vec3 CustomToneMapping(vec3 c){ return c; }
/* jasność winiety: środek 1, rogi 0,83 */
float filmWinieta(uint k){ vec2 r=gl_FragCoord.xy*(vec2(k&1023u,(k>>10u)&1023u)*(1./524288.))-.5; float q=dot(r,r); return 1.-.68*q*q; }
vec3 filmKolor(vec3 c){
 uint k=uint(toneMappingExposure); float l=min(dot(c,vec3(.309,.608,.113)),1.); vec3 b=vec3(1.,.96,.87), t=vec3(.36,1.03,.7); vec2 s=vec2(.0515,-.0979); vec4 a=vec4(1.6611,-5.2222,6.1111,1.3611);
 if((k&1048576u)==0u){ b=vec3(1.); s*=.25; t=vec3(.6,1.02,.85); a=vec4(38.68333,-95.33333,60.,38.53333); }   /* dzień: biel bez odcienia, przesunięcie barw cztery razy słabsze, środek kontrastu wyżej (0,6), a światła zaginają się dopiero od 0,85, żeby chmury i śnieg były białe i nie płaskie */
 /* t: środek kontrastu, podstawa, próg świateł; łagodny kontrast; przy samej czerni i bieli nachylenie zostaje; do tego światła cieplej, cienie chłodniej */
 float f=t.y+.7725*l*(1.-l)*(l-t.x); c.rb*=f+s*(clamp(l*2.1-.34,0.,1.)-.66); c.g*=f;
 /* światła: od progu (złota godzina 0,7, dzień 0,85) narastają coraz wolniej, odcień zostaje, a najjaśniejsze bieleją, o złotej godzinie do ciepłej bieli */
 float m=max(c.r,max(c.g,c.b)); if(m>t.z){ float w=m*(a.y+m*a.z), n=(w+a.w)/(w+a.x); c=mix(c*(n/m),n*b,clamp(m*1.05-.98,0.,.85)); }
 /* ziarno: co klatkę inne, od -1,5 do 1,5 na 255 */
 vec2 p=fract(gl_FragCoord.xy*vec2(.1031,.113)+float(k>>21u)*vec2(.618,.367)); p+=dot(p,p.yx+33.33);
 return c*filmWinieta(k)+(fract(p.x*p.y)-.5)*(3./255.);
}`;
  /* materiały Three.js kończą się na tym kawałku; własne shadery wstawiają „film” albo, gdy tylko dodają światło, samą winietę */
  C.film = '#ifdef TONE_MAPPING\nif(FILM) gl_FragColor.rgb=filmKolor(gl_FragColor.rgb);\n#endif';
  C.film_winieta = '#ifdef TONE_MAPPING\nif(FILM) gl_FragColor.rgb*=filmWinieta(uint(toneMappingExposure));\n#endif';
  C.dithering_fragment += '\n#include <film>';

  const wl = { value: 0 }, r = new THREE.Vector2(), odwr = x => Math.min(1023, Math.max(1, Math.round(524288 / x))); let klatek = 0;
  L.film = { wl, efekt: {
    wlacz(g) { wl.value = 1; this.klatka(g); },
    wylacz(g) { wl.value = 0; g.renderer.toneMappingExposure = 0; },
    klatka(g) { const o = g.renderer.getDrawingBufferSize(r); g.renderer.toneMappingExposure = odwr(o.x) + 1024 * (odwr(o.y) + 1024 * ((L.chmury?.wl.zlota ? 1 : 0) + 2 * (klatek++ % 8))); },
  } };
})();
