/* SZYBSZE ŚWIATŁO: ten sam wzór co w Three.js, zapisany zwarcie dla jednego słońca i jednego nieba.
   Oryginał liczy kilka rzeczy dwa razy i trzyma w karcie tyle liczb naraz, że duże shadery (teren, pas) wpadają w wolniejszy tryb.
   Działa tylko tam, gdzie wzór jest dokładnie ten sam: zwykły materiał, jedno słońce, jedno światło nieba, bez mapy otoczenia.
   W każdym innym przypadku zostaje oryginalny kod Three.js.
   LK_PROSTE = miasto: nawierzchnia i dalekie ściany bez połysku; z LK_SZYBY zostaje odbicie nieba i słońca w szkle.
   LK_BEZMETALU = materiał na pewno bez metalu, LK_MAT = na pewno matowy (teren): odpada wygładzanie ostrego horyzontu w odbiciu.

   ŚWIATŁO ZE ZDJĘCIA NIEBA (efekt HDRI, js/efekty/hdri.js): hdWl = 1 zamienia dwukolorowe światło nieba na światło ze zdjęcia.
   hdS to światło z każdej strony świata zapisane w 9 kolorach (harmoniczne sferyczne), tanie, bez tekstury.
   HD_MAPA mają tylko materiały, na których widać odbicia: tam dochodzi zdjęcie nieba, tym bardziej rozmyte, im większe roughness. */
(function () {
  const C = THREE.ShaderChunk;
  LOT.hdU = { hdWl: { value: 0 }, hdS: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, hdMapa: { value: null } };
  C.common += `
#if defined( STANDARD ) && ! defined( PHYSICAL ) && ! defined( USE_ENVMAP ) && ! defined( USE_LIGHTMAP ) && ! defined( IOR ) && ! defined( USE_DIFFUSE_ROUGHNESS ) && ! defined( USE_RETROREFLECTION ) && NUM_DIR_LIGHTS == 1 && NUM_HEMI_LIGHTS == 1 && NUM_POINT_LIGHTS == 0 && NUM_SPOT_LIGHTS == 0 && NUM_RECT_AREA_LIGHTS == 0
#define LK 1
#endif
`;
  C.lights_pars_begin = `uniform float hdWl; uniform vec3 hdS[9];
#ifdef HD_MAPA
uniform samplerCube hdMapa;
#endif
vec3 hdSwiat(vec3 v){ return (vec4(v,0.)*viewMatrix).xyz; }
vec3 hdSuma(vec3 n){ return max(hdS[0]+hdS[1]*n.y+hdS[2]*n.z+hdS[3]*n.x+hdS[4]*(n.x*n.y)+hdS[5]*(n.y*n.z)+hdS[6]*(3.*n.z*n.z-1.)+hdS[7]*(n.x*n.z)+hdS[8]*(n.x*n.x-n.y*n.y),0.); }
/* ile nieba pada na powierzchnię zwróconą w stronę n i co się odbija w kierunku r (układ kamery) */
vec3 hdPada(vec3 n){ return hdSuma(hdSwiat(n)); }
vec3 hdOdbicie(vec3 r,float sz){
#ifdef HD_MAPA
 return textureLod(hdMapa,hdSwiat(r),sz*5.).rgb*(1.9-.9*sz);   /* gładkie trochę mocniej, żeby niebo było widać w blasze i szybach tak wyraźnie jak dotąd */
#else
 return hdSuma(hdSwiat(r))*RECIPROCAL_PI;
#endif
}
${C.lights_pars_begin}`.replace(/(vec3 getHemisphereLightIrradiance[\s\S]*?)return irradiance;/, '$1return hdWl>.5?hdPada(normal):irradiance;')
    .replace(/(vec3 getIndirectLightRadiance[\s\S]*?)return radiance;/, '$1return hdWl>.5?hdOdbicie(normalize(mix(lookupVec,lookupNormal,pow4(roughness))),roughness):radiance;');
  C.lights_physical_fragment = `#ifdef LK
PhysicalMaterial material; vec3 geometryNormal=normal, geometryViewDir=normalize(vViewPosition); float lkM=metalnessFactor;
{ vec3 q=max(abs(dFdx(nonPerturbedNormal)),abs(dFdy(nonPerturbedNormal))); material.roughness=min(max(roughnessFactor,.045)+max(max(q.x,q.y),q.z),1.); }
#ifdef LK_BEZMETALU
material.specularColorBlended=vec3(.04);
#else
material.specularColorBlended=mix(vec3(.04),diffuseColor.rgb,lkM);
#endif
#else
${C.lights_physical_fragment}
#endif`;
  C.lights_fragment_begin = `#ifdef LK
IncidentLight directLight;
{
 DirectionalLight directionalLight=directionalLights[0]; getDirectionalLightInfo( directionalLight, directLight );
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
 DirectionalLightShadow lkC=directionalLightShadows[0];
 directLight.color*=receiveShadow?getShadow(directionalShadowMap[0],lkC.shadowMapSize,lkC.shadowIntensity,lkC.shadowBias,lkC.shadowRadius,vDirectionalShadowCoord[0]):1.;
 #endif
 #ifdef LK_PROSTE
 vec3 pS=directLight.direction, pL=directLight.color*saturate(dot(normal,pS)), pD=RECIPROCAL_PI*diffuseColor.rgb;
 reflectedLight.indirectDiffuse=(hdWl>.5?hdPada(normal):ambientLightColor+mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,.5*dot(normal,hemisphereLights[0].direction)+.5))*pD;
 #ifdef LK_SZYBY
 if(lkM>.02){ vec3 pH=normalize(pS+geometryViewDir); float g=1.-saturate(dot(normal,geometryViewDir)), g2=g*g, sz=roughnessFactor, a2=pow4(sz), nh=saturate(dot(normal,pH)), q=1.-nh*nh*(1.-a2); vec3 F=material.specularColorBlended; F+=(1.-F)*g2*g2*g; pD*=1.-lkM; reflectedLight.indirectDiffuse*=1.-lkM;
  vec3 r=reflect(-geometryViewDir,normal); reflectedLight.indirectSpecular=F*(hdWl>.5?hdOdbicie(r,sz):(ambientLightColor+mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,step(0.,dot(r,hemisphereLights[0].direction))))*RECIPROCAL_PI); reflectedLight.directSpecular=pL*F*(.25*RECIPROCAL_PI*a2/(q*q)); }
 #endif
 reflectedLight.directDiffuse=pL*pD;
 #else
 vec3 S=directLight.direction, H=normalize(S+geometryViewDir); float sz=material.roughness, a=sz*sz, a2=a*a, a1=1.-a2;
 float nv=saturate(dot(normal,geometryViewDir)), nl=saturate(dot(normal,S)), nh=saturate(dot(normal,H)), vh=saturate(dot(geometryViewDir,H));
 vec2 ab=textureLod(dfgLUT,vec2(sz,nv),0.).rg; float E=ab.x+ab.y, f=exp2((-5.55473*vh-6.98316)*vh), d=1.-nh*nh*a1;
 float vd=.5/max(nl*sqrt(a2+a1*nv*nv)+nv*sqrt(a2+a1*nl*nl),EPSILON)*RECIPROCAL_PI*a2/(d*d), Fs=.04*ab.x+ab.y, Fm=Fs*.08571424/(1.-(1.-E)*.08571424)*(1.-E);
 /* niebo odbite w powierzchni o danym połysku: w górę kolor nieba, w dół kolor ziemi */
 vec3 r=normalize(mix(reflect(-geometryViewDir,normal),normal,a2)); float rl=dot(r,hemisphereLights[0].direction), t=2.*a/(1.+a), sr=t*t*(1.-rl*rl);
 #ifdef LK_MAT
 float hw=saturate(rl/max(2.*sqrt(rl*rl+sr),2e-4)+.5);
 #else
 float pw=.5*length(vec2(dFdx(rl),dFdy(rl))), hw=saturate(rl/max(sqrt((rl+pw)*(rl+pw)+sr)+sqrt((rl-pw)*(rl-pw)+sr),2e-4)+.5);
 #endif
 vec3 L=directLight.color*nl, odb, pada;
 if(hdWl>.5){ odb=hdOdbicie(r,sz); pada=hdPada(normal); }
 else { odb=(ambientLightColor+mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,hw))*RECIPROCAL_PI; pada=ambientLightColor+mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,.5*dot(normal,hemisphereLights[0].direction)+.5); }
 #ifdef LK_BEZMETALU
 vec3 df=RECIPROCAL_PI*diffuseColor.rgb; reflectedLight.directSpecular=L*((.04*(1.-f)+f)*vd*(.96+.04/E)); reflectedLight.indirectSpecular=odb*(Fs+Fm);
 #else
 vec3 F0=material.specularColorBlended, df=RECIPROCAL_PI*(1.-lkM)*diffuseColor.rgb; reflectedLight.directSpecular=L*(F0*(1.-f)+f)*(vd*(1.+F0*(1./E-1.)));
 vec3 Ms=diffuseColor.rgb*ab.x+ab.y, Ma=diffuseColor.rgb*.952381+.047619; reflectedLight.indirectSpecular=odb*mix(vec3(Fs+Fm),Ms+Ms*Ma/(1.-(1.-E)*Ma)*(1.-E),lkM);
 #endif
 reflectedLight.directDiffuse=L*df*(.96-.96*f);
 reflectedLight.indirectDiffuse=pada*df*(1.-Fs-Fm);
 #endif
}
#else
${C.lights_fragment_begin}
#endif`;
  for (const n of ['lights_fragment_maps', 'lights_fragment_end']) C[n] = `#ifndef LK\n${C[n]}\n#endif`;
})();
