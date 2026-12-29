// Bass Tracking · Vista 3D dentro del mapa.
// Copia lo que se está viendo en el mapa 2D (fotos, carta de profundidad, sombra, agua caliente y fría, zonas,
// casas, cortados, caminos, isobatas, marcas, capturas, ruta…) sobre el relieve del IGN y el fondo del embalse.
// Se abre encima del mapa sin salir de la página: el GPS, los avisos y la navegación siguen funcionando.
import * as THREE from 'three';
import { OrbitControls } from './lib/OrbitControls.js';

const $ = id => document.getElementById(id);
const t2 = (la,lo,z)=>{ const n=2**z; return [(lo+180)/360*n, (1-Math.asinh(Math.tan(la*Math.PI/180))/Math.PI)/2*n]; };
const t2ll = (x,y,z)=>{ const n=2**z; return [Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI, x/n*360-180]; };
const cargaImg = (src, cors)=>new Promise((ok,ko)=>{ const i=new Image(); if (cors) i.crossOrigin='anonymous'; i.onload=()=>ok(i); i.onerror=()=>ko(src); i.src=src; });
const conTiempo = (p, ms)=>Promise.race([p, new Promise(ok=>setTimeout(()=>ok(null), ms))]);
const mismoOrigen = u => { try{ return new URL(u, location.href).origin===location.origin || /^(blob|data):/.test(u); }catch(e){ return false; } };
const pausa = () => new Promise(r=>setTimeout(r,0));

let UI=null, estado=null;

function creaUI(){
  if (UI) return UI;
  document.head.insertAdjacentHTML('beforeend', `<style>
#v3d{position:fixed;inset:0;z-index:5000;background:#9fc4e8;display:none;touch-action:none}
#v3d canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#v3d .bar{position:absolute;left:8px;right:8px;top:max(8px,env(safe-area-inset-top));display:flex;gap:6px;flex-wrap:wrap;z-index:2}
#v3d .bar button,#v3d .bar select{font:14px system-ui,sans-serif;color:#eaf2ff;background:rgba(8,24,48,.85);border:1px solid rgba(255,255,255,.25);border-radius:18px;padding:7px 12px}
#v3dInfo{position:absolute;left:8px;right:8px;bottom:max(10px,env(safe-area-inset-bottom));z-index:2;background:rgba(8,24,48,.88);color:#eaf2ff;border-radius:10px;padding:8px 12px;font:13px/1.45 system-ui,sans-serif;max-height:42vh;overflow:auto}
#v3dInfo a{color:#7fd3ff} #v3dInfo button{font:13px system-ui;margin:4px 4px 0 0;padding:4px 10px;border-radius:12px;border:1px solid #7fd3ff;background:#123;color:#eaf2ff}
#v3dInfo .x{float:right;border:0;background:none;font-size:18px;margin:0;padding:0 4px}
#v3dLoad{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:3;color:#081830;font:16px system-ui;text-align:center;padding:20px;background:rgba(159,196,232,.6)}
</style>`);
  const d=document.createElement('div'); d.id='v3d';
  d.innerHTML = `<canvas id="v3dC"></canvas>
  <div class="bar">
    <button id="v3dBack">‹ Mapa</button>
    <select id="v3dCapa"><option value="mapa">Como en el mapa</option><option value="now">Solo foto actual</option><option value="old">Solo foto antigua</option></select>
    <select id="v3dEx"><option value="1">Relieve ×1</option><option value="1.5">×1,5</option><option value="2" selected>×2</option><option value="3">×3</option></select>
    <select id="v3dAgua"><option value="0.35">🌊 Agua transparente</option><option value="0.75">🌊 Agua opaca</option><option value="0">Sin agua</option></select>
    <select id="v3dArea"><option value="13">Vista amplia</option><option value="15">Vista cercana</option></select>
    <button id="v3dSync" title="Volver a copiar lo que se ve en el mapa">🔄</button>
  </div>
  <div id="v3dLoad">Cargando…</div>
  <div id="v3dInfo"></div>`;
  document.body.appendChild(d);
  const canvas=$('v3dC');
  const renderer=new THREE.WebGLRenderer({canvas, antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new THREE.Scene(); scene.background=new THREE.Color(0x9fc4e8); scene.fog=new THREE.Fog(0x9fc4e8, 8000, 30000);
  const camera=new THREE.PerspectiveCamera(50, 1, 5, 80000);
  const controls=new OrbitControls(camera, canvas); controls.enableDamping=true; controls.maxPolarAngle=Math.PI*0.49;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.15)); const sun=new THREE.DirectionalLight(0xffffff,0.85); sun.position.set(-1,2,1); scene.add(sun);
  UI={d, canvas, renderer, scene, camera, controls, grupo:null, sprites:[]};
  const tam=()=>{ const w=innerWidth, h=innerHeight; renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); };
  addEventListener('resize', tam); tam();
  $('v3dBack').onclick=cierra;
  $('v3dEx').onchange=()=>construye(false);
  $('v3dCapa').onchange=()=>construye(false);
  $('v3dArea').onchange=()=>construye(true);
  $('v3dSync').onclick=()=>construye(false);
  $('v3dAgua').onchange=()=>{ if (estado && estado.agua){ const o=+$('v3dAgua').value; estado.agua.visible=o>0; estado.agua.material.opacity=o; } };
  // tocar: marcador (su ficha del mapa) o terreno (la misma ficha que al tocar el mapa)
  const ray=new THREE.Raycaster(); let p0=null;
  canvas.addEventListener('pointerdown', e=>{ p0=[e.clientX,e.clientY]; });
  canvas.addEventListener('pointerup', e=>{ if (!p0 || Math.hypot(e.clientX-p0[0], e.clientY-p0[1])>8 || !estado) return;
    const r=canvas.getBoundingClientRect(), v=new THREE.Vector2((e.clientX-r.left)/r.width*2-1, -(e.clientY-r.top)/r.height*2+1);
    ray.setFromCamera(v, camera);
    const hs=ray.intersectObjects(UI.sprites, false); if (hs.length){ fichaMarcador(hs[0].object.userData); return; }
    const ht=ray.intersectObject(estado.malla, false); if (ht.length){ const ll=estado.aLL(ht[0].point); fichaPunto(ll); } });
  renderer.setAnimationLoop(()=>{ if (d.style.display==='none') return; controls.update(); vivo(); renderer.render(scene, camera); });
  return UI;
}

// ---------------------------------------------------------------------------------------------------
// Qué hay en el mapa 2D
// ---------------------------------------------------------------------------------------------------
function panelDe(l){ const n=(l.options&&l.options.pane) || (l instanceof L.Marker ? 'markerPane' : (l instanceof L.GridLayer ? 'tilePane' : 'overlayPane')); return map.getPane(n) || map.getPane('overlayPane'); }
function zPanel(p){ const z=parseInt(getComputedStyle(p).zIndex); return isNaN(z) ? 400 : z; }
function capas(modo){
  const raster=[], vect=[], marc=[];
  map.eachLayer(l=>{
    if (l instanceof L.Popup || l instanceof L.Tooltip) return;
    if (typeof me!=='undefined' && (l===me || l===meAcc)) return;           // mi posición va aparte, en directo
    const p=panelDe(l); if (p.style.display==='none') return;
    const op=(parseFloat(p.style.opacity||'1'))*(l.options && l.options.opacity!=null ? l.options.opacity : 1);
    if (op<=0.01) return;
    const z=zPanel(p), blend=p.style.mixBlendMode||'';
    if (l instanceof L.GridLayer){
      const dir=l._dir;
      if (modo!=='mapa'){ if ((modo==='now'&&dir==='now') || (modo==='old'&&dir==='antigua')) raster.push({l, op:1, z, blend:''}); return; }
      raster.push({l, op, z, blend}); return; }
    if (l instanceof L.ImageOverlay){ if (modo==='mapa') raster.push({l, op, z, blend, img:true}); return; }
    if (l instanceof L.Marker){ marc.push({l, z}); return; }
    if (l instanceof L.CircleMarker && !(l instanceof L.Circle)){ marc.push({l, z, punto:true}); return; }
    if (l instanceof L.Path){ vect.push({l, op, z}); return; }
  });
  if (modo!=='mapa' && !raster.length){   // las fotos están ocultas en el mapa: se cogen igualmente
    map.eachLayer(l=>{ if (l instanceof L.GridLayer && ((modo==='now'&&l._dir==='now')||(modo==='old'&&l._dir==='antigua'))) raster.push({l, op:1, z:240, blend:''}); });
    if (!raster.length && typeof now!=='undefined') raster.push({l:modo==='old'&&typeof hist!=='undefined'?hist:now, op:1, z:240, blend:''});
  }
  raster.sort((a,b)=>a.z-b.z); vect.sort((a,b)=>a.z-b.z);
  return {raster, vect, marc};
}
// una tesela de cualquier capa a cualquier zoom
function tesela(l, x, y, z){
  if (l instanceof L.TileLayer){
    const viejo=l._tileZoom; l._tileZoom=z; let u=null; try{ const c=L.point(x,y); c.z=z; u=l.getTileUrl(c); }catch(e){} l._tileZoom=viejo;
    if (!u) return Promise.resolve(null);
    return conTiempo(cargaImg(u, !mismoOrigen(u)).catch(()=>null), 15000);
  }
  return conTiempo(new Promise(ok=>{ try{ const c=L.point(x,y); c.z=z; let el=null, hecho=false;
      el=l.createTile(c, (err, t)=>{ if (hecho) return; hecho=true; ok(err ? null : (t||el)); });
      if (el && el.tagName==='IMG' && el.complete && el.naturalWidth && !hecho){ hecho=true; ok(el); }
    }catch(e){ ok(null); } }), 15000);
}

// ---------------------------------------------------------------------------------------------------
// Construir la escena
// ---------------------------------------------------------------------------------------------------
async function construye(recentrar){
  const U=creaUI(), load=$('v3dLoad'); load.style.display='flex'; load.textContent='Copiando el mapa sobre el relieve…';
  const ver = estado ? ++estado.ver : 1;
  const zt=+$('v3dArea').value, ex=+$('v3dEx').value, modo=$('v3dCapa').value;
  const c = estado ? estado.centro : map.getCenter();
  const lat0=c.lat, lon0=c.lng, N=3, SEG=128;
  const [fx,fy]=t2(lat0,lon0,zt), x0=Math.floor(fx)-1, y0=Math.floor(fy)-1;
  const tileM=40075016.686*Math.cos(lat0*Math.PI/180)/2**zt, size=N*tileM;
  // relieve: fondo del embalse donde lo hay; fuera, el terreno del IGN
  const G=N*(SEG-1)+1, hs=new Float32Array(G*G).fill(NaN), enVaso=new Uint8Array(G*G);
  const cv=document.createElement('canvas'); cv.width=cv.height=SEG; const cx=cv.getContext('2d',{willReadFrequently:true}); cx.imageSmoothingEnabled=false;
  const KF=FONDO ? (FONDO.L-FONDO.H0)/253 : 0;
  const leeTesela = async (dir,i,j,minZ)=>{ for (let zz=zt; zz>=minZ; zz--){ const f=2**(zt-zz), X=Math.floor((x0+i)/f), Y=Math.floor((y0+j)/f);
      try{ const im=await cargaImg(`tiles/${dir}/${zz}/${X}/${Y}.png`); const s=im.width/f; cx.clearRect(0,0,SEG,SEG); cx.drawImage(im, ((x0+i)-X*f)*s, ((y0+j)-Y*f)*s, s, s, 0,0,SEG,SEG); return cx.getImageData(0,0,SEG,SEG).data; }catch(e){} }
    return null; };
  let hay=0;
  for (let j=0;j<N;j++) for (let i=0;i<N;i++){
    const a=await leeTesela('altura',i,j,13), f=FONDO ? await leeTesela('fondo',i,j,11) : null; if (!a && !f) continue; hay++;
    for (let v=0;v<SEG;v++) for (let u=0;u<SEG;u++){ const k=(v*SEG+u)*4, g=(j*(SEG-1)+v)*G+i*(SEG-1)+u;
      if (f && f[k] && f[k+3]){ hs[g]=FONDO.H0+(f[k]-1)*KF; enVaso[g]=1; } else if (a) hs[g]=-10000+(a[k]*65536+a[k+1]*256+a[k+2])*0.1; } }
  if (!hay){ load.textContent='No hay datos de relieve en esta zona: acércate al embalse en el mapa y vuelve a abrir la vista 3D.'; return; }
  let hmin=Infinity, hmax=-Infinity; for (const h of hs) if (!isNaN(h)){ if (h<hmin) hmin=h; if (h>hmax) hmax=h; }
  // donde no hay datos (borde del relieve descargado): el valor del vecino más cercano, sin agujeros ni paredes
  { let cola=[]; for (let k=0;k<hs.length;k++) if (!isNaN(hs[k])) cola.push(k);
    while (cola.length){ const sig=[]; for (const k of cola){ const x=k%G, y=(k/G)|0;
        for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const xx=x+dx, yy=y+dy; if (xx<0||yy<0||xx>=G||yy>=G) continue; const j=yy*G+xx; if (isNaN(hs[j])){ hs[j]=hs[k]; sig.push(j); } } }
      cola=sig; } }
  if (estado && estado.ver!==ver) return;
  // textura: lo mismo que el mapa, un poco más detallado que la malla
  const maxT=U.renderer.capabilities.maxTextureSize, sub = maxT>=4096 && zt<=13 ? 4 : 2, TZ=zt+Math.log2(sub), TS=256, W=N*sub*TS;
  const tex=document.createElement('canvas'); tex.width=tex.height=W; const tc=tex.getContext('2d');
  const bgm=getComputedStyle(map.getContainer()).backgroundColor; tc.fillStyle = bgm && !/rgba\(0, 0, 0, 0\)|transparent/.test(bgm) ? bgm : '#dddddd'; tc.fillRect(0,0,W,W);
  const {raster, vect, marc}=capas(modo);
  const px = (la,lo)=>{ const [X,Y]=t2(la,lo,TZ); return [(X-x0*sub)*TS, (Y-y0*sub)*TS]; };
  let hechos=0, total=raster.length;
  for (const r of raster){
    load.textContent=`Copiando el mapa sobre el relieve… ${Math.round(hechos/Math.max(1,total)*100)} %`;
    tc.save(); tc.globalAlpha=r.op; if (r.blend==='multiply') tc.globalCompositeOperation='multiply';
    if (r.img){ const b=r.l.getBounds(), [ax,ay]=px(b.getNorth(),b.getWest()), [bx,by]=px(b.getSouth(),b.getEast()), im=r.l._image;
      try{ if (im && im.complete && mismoOrigen(im.src)) tc.drawImage(im, ax, ay, bx-ax, by-ay); }catch(e){} }
    else { const jobs=[]; for (let j=0;j<N*sub;j++) for (let i=0;i<N*sub;i++) jobs.push(tesela(r.l, x0*sub+i, y0*sub+j, TZ).then(t=>{ if (!t) return;
        try{ const prueba=document.createElement('canvas'); prueba.width=prueba.height=1; const pc=prueba.getContext('2d'); pc.drawImage(t,0,0,1,1); pc.getImageData(0,0,1,1);   // sin CORS no se puede usar en 3D
          tc.drawImage(t, i*TS, j*TS, TS, TS); }catch(e){} }));
      await Promise.all(jobs); }
    tc.restore(); hechos++; await pausa();
    if (estado && estado.ver!==ver) return;
  }
  // líneas y polígonos (cortados, caminos, isobatas, orilla, ruta, rastro, zonas…)
  const k=W/1100;   // grosor de línea parecido al del móvil
  for (const v of vect){ const l=v.l, o=l.options; if (o.stroke===false && !o.fill) continue;
    const anillos = l instanceof L.Circle ? null : (()=>{ let ls=l.getLatLngs(); const out=[]; const rec=a=>{ if (!a.length) return; if (a[0] instanceof L.LatLng) out.push(a); else a.forEach(rec); }; rec(ls); return out; })();
    tc.save(); tc.globalAlpha=v.op; tc.lineJoin='round'; tc.lineCap=o.lineCap||'round';
    tc.beginPath();
    if (l instanceof L.Circle){ const cc=l.getLatLng(), [X,Y]=px(cc.lat,cc.lng), [X2]=px(cc.lat, cc.lng + l.getRadius()/(111320*Math.cos(cc.lat*Math.PI/180))); tc.arc(X,Y,Math.max(1,X2-X),0,Math.PI*2); }
    else for (const a of anillos){ a.forEach((p,i)=>{ const [X,Y]=px(p.lat,p.lng); i?tc.lineTo(X,Y):tc.moveTo(X,Y); }); if (l instanceof L.Polygon) tc.closePath(); }
    const relleno = o.fill || l instanceof L.Polygon && o.fill!==false;
    if (relleno && o.fill!==false){ tc.globalAlpha=v.op*(o.fillOpacity!=null?o.fillOpacity:0.2); tc.fillStyle=o.fillColor||o.color||'#3388ff'; tc.fill(o.fillRule||'evenodd'); }
    if (o.stroke!==false){ tc.globalAlpha=v.op*(o.opacity!=null?o.opacity:1); tc.strokeStyle=o.color||'#3388ff'; tc.lineWidth=Math.max(1,(o.weight||3)*k);
      if (o.dashArray){ tc.setLineDash(String(o.dashArray).split(/[ ,]+/).map(x=>+x*k)); } tc.stroke(); }
    tc.restore(); }
  if (estado && estado.ver!==ver) return;
  // malla
  if (UI.grupo){ UI.scene.remove(UI.grupo); UI.grupo.traverse(o=>{ if (o.geometry) o.geometry.dispose(); if (o.material){ if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
  const grupo=new THREE.Group(); UI.grupo=grupo; UI.sprites=[];
  const geo=new THREE.PlaneGeometry(size,size,G-1,G-1); geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position; for (let i=0;i<pos.count;i++) pos.setY(i,(hs[i]-hmin)*ex); geo.computeVertexNormals();
  const tx=new THREE.CanvasTexture(tex); tx.colorSpace=THREE.SRGBColorSpace; tx.anisotropy=U.renderer.capabilities.getMaxAnisotropy();
  const malla=new THREE.Mesh(geo, new THREE.MeshLambertMaterial({map:tx})); grupo.add(malla);
  // altura del relieve en un punto
  const alto = (la,lo)=>{ const [X,Y]=t2(la,lo,zt), gx=(X-x0)/N*(G-1), gy=(Y-y0)/N*(G-1); if (gx<0||gy<0||gx>G-1||gy>G-1) return null;
    const i=Math.min(G-2,Math.floor(gx)), j=Math.min(G-2,Math.floor(gy)), fx_=gx-i, fy_=gy-j, h=(a,b)=>hs[b*G+a];
    return h(i,j)*(1-fx_)*(1-fy_)+h(i+1,j)*fx_*(1-fy_)+h(i,j+1)*(1-fx_)*fy_+h(i+1,j+1)*fx_*fy_; };
  const aXYZ = (la,lo,dh)=>{ const [X,Y]=t2(la,lo,zt), z=alto(la,lo); if (z===null) return null; return new THREE.Vector3((X-x0)/N*size-size/2, (z-hmin)*ex+(dh||0), (Y-y0)/N*size-size/2); };
  const aLL = p=>{ const X=(p.x+size/2)/size*N+x0, Y=(p.z+size/2)/size*N+y0; return t2ll(X,Y,zt); };
  // agua al nivel puesto
  let agua=null; const opA=+$('v3dAgua').value;
  if (H!==null){
    // solo dentro del embalse y donde el fondo queda por debajo del nivel (no en otros valles bajos de alrededor)
    const mc=document.createElement('canvas'); mc.width=mc.height=G; const mg=mc.getContext('2d'), md=mg.createImageData(G,G);
    for (let i=0;i<G*G;i++){ const v = enVaso[i] && hs[i]<H ? 255 : 0; md.data[i*4]=md.data[i*4+1]=md.data[i*4+2]=v; md.data[i*4+3]=255; }
    mg.putImageData(md,0,0); const am=new THREE.CanvasTexture(mc);
    agua=new THREE.Mesh(new THREE.PlaneGeometry(size,size), new THREE.MeshPhongMaterial({color:0x1d5e86, transparent:true, opacity:opA||0.35, shininess:80, depthWrite:false, alphaMap:am, alphaTest:0.5}));
    agua.rotation.x=-Math.PI/2; agua.position.y=(H-hmin)*ex; agua.visible=opA>0; agua.renderOrder=1; grupo.add(agua); }
  // marcadores: los mismos iconos y fichas que en el mapa
  const cache={};
  for (const m of marc){ const ll=m.l.getLatLng(); const p=aXYZ(ll.lat, ll.lng, 0); if (!p) continue;
    const tex_=await spriteTex(m.l, m.punto, cache); if (!tex_) continue;
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex_.t, depthTest:true, transparent:true}));
    const sc=tex_.px/innerHeight*1.15; s.scale.set(sc*tex_.ar, sc, 1); s.material.sizeAttenuation=false;
    // sobre el fondo si está bajo el agua (se ve a través del agua) y un poco por encima del terreno
    p.y += 6*ex; s.position.copy(p); s.renderOrder=2; s.userData={l:m.l}; grupo.add(s); UI.sprites.push(s); }
  UI.scene.add(grupo);
  // mi posición, en directo
  const yo=new THREE.Sprite(new THREE.SpriteMaterial({map:texTexto('⛵','#00c853','#fff',34), depthTest:false, transparent:true})); yo.material.sizeAttenuation=false; yo.scale.set(0.045,0.045,1); yo.visible=false; yo.renderOrder=3; grupo.add(yo);
  const centro=L.latLng(lat0,lon0);
  const viejo=estado; estado={ver, centro, malla, agua, aXYZ, aLL, hmin, ex, size, yo, zt, N, x0, y0};
  // cámara
  const pc=aXYZ(lat0,lon0,0) || new THREE.Vector3(0,(hmax-hmin)*ex/2,0);
  if (!viejo || recentrar){ U.camera.position.set(pc.x+size*0.25, pc.y+size*0.35, pc.z+size*0.45); U.controls.target.copy(pc); }
  U.controls.maxDistance=size*1.5; U.camera.far=size*20; U.camera.updateProjectionMatrix(); U.controls.update();
  load.style.display='none';
  const cuantos={casas:0, otros:0}; marc.forEach(m=>{ const h=(m.l.options.icon&&m.l.options.icon.options.html)||''; if (/det-ico/.test(h)) cuantos.casas++; else cuantos.otros++; });
  $('v3dInfo').innerHTML = `<b>Vista 3D</b> · zona de ${(size/1000).toFixed(1).replace('.',',')} km · cotas ${Math.round(hmin)}–${Math.round(hmax)} m · relieve ×${ex}`
    + (H!==null?` · agua a ${H.toFixed(1).replace('.',',')} m`:' · pon el % del embalse en el mapa para ver el agua')
    + `<br>${modo==='mapa'?'Lo mismo que en el mapa':'Foto sola, con las marcas del mapa'}: ${cuantos.casas} estructuras, ${cuantos.otros} marcas y puntos, ${vect.length} líneas y zonas, ${raster.length} capas de imagen.`
    + `<br><span style="color:#9fb3cf">Un dedo: girar · dos: acercar e inclinar · toca un icono o el terreno para ver su ficha · 🔄 copia de nuevo lo que haya en el mapa.</span>`;
}

// iconos: el mismo emoji, color y borde que el icono del mapa
function texTexto(txt, fondo, borde, fs, color){
  const c=document.createElement('canvas'), g=c.getContext('2d'); g.font=`bold ${fs}px system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif`;
  const w=Math.max(fs*1.25, g.measureText(txt).width+fs*0.6), h=fs*1.4; c.width=Math.ceil(w)+6; c.height=Math.ceil(h)+6;
  g.font=`bold ${fs}px system-ui,"Apple Color Emoji","Segoe UI Emoji",sans-serif`; g.textAlign='center'; g.textBaseline='middle';
  if (fondo){ g.fillStyle=fondo; g.strokeStyle=borde||'#fff'; g.lineWidth=3; const r=h/2; g.beginPath(); g.roundRect ? g.roundRect(3,3,w,h,r) : g.rect(3,3,w,h); g.fill(); g.stroke(); g.fillStyle='#fff'; }
  else { g.shadowColor='#000'; g.shadowBlur=6; g.fillStyle=color||'#fff'; }
  g.fillText(txt, c.width/2, c.height/2+1);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t._ar=c.width/c.height; t._px=c.height; return t;
}
async function spriteTex(l, punto, cache){
  if (punto){ const o=l.options, key='cm'+o.fillColor+o.color+o.radius; if (cache[key]) return cache[key];
    const r=Math.max(4,o.radius||8)*2, c=document.createElement('canvas'); c.width=c.height=r*2+8; const g=c.getContext('2d');
    g.beginPath(); g.arc(c.width/2,c.height/2,r,0,Math.PI*2); g.globalAlpha=o.fillOpacity!=null?Math.max(0.35,o.fillOpacity):0.6; g.fillStyle=o.fillColor||o.color||'#3388ff'; g.fill();
    g.globalAlpha=1; g.lineWidth=(o.weight||2)*2; g.strokeStyle=o.color||'#fff'; if (o.stroke!==false) g.stroke();
    const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return cache[key]={t, ar:1, px:c.height/2}; }
  const ic=l.options.icon, op=ic&&ic.options||{};
  if (op.iconUrl){ const key='u'+op.iconUrl; if (cache[key]) return cache[key];
    try{ const im=await cargaImg(op.iconUrl, !mismoOrigen(op.iconUrl)); const t=new THREE.Texture(im); t.needsUpdate=true; t.colorSpace=THREE.SRGBColorSpace; return cache[key]={t, ar:im.width/im.height, px:(op.iconSize&&op.iconSize[1])||32}; }catch(e){ return null; } }
  const html=String(op.html||''); const key='h'+html; if (cache[key]) return cache[key];
  if (/<svg/i.test(html)){ try{ let s=html.match(/<svg[\s\S]*<\/svg>/i)[0]; if (!/xmlns=/.test(s)) s=s.replace(/<svg/i,'<svg xmlns="http://www.w3.org/2000/svg"');
      const im=await cargaImg('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s)); const c=document.createElement('canvas'); c.width=im.width||48; c.height=im.height||48; c.getContext('2d').drawImage(im,0,0,c.width,c.height);
      const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return cache[key]={t, ar:c.width/c.height, px:(op.iconSize&&op.iconSize[1])||32}; }catch(e){} }
  const tmp=document.createElement('div'); tmp.innerHTML=html; const txt=(tmp.textContent||'').trim() || '📍';
  const bg=(html.match(/background(?:-color)?:\s*([^;"]+)/)||[])[1], bd=(html.match(/border:[^;"]*?(#[0-9a-f]{3,8}|rgba?\([^)]*\)|white|black)/i)||[])[1];
  const col=(html.match(/[;"' ]color:\s*([^;"]+)/)||[])[1];
  const t=texTexto(txt.slice(0,6), bg&&!/gradient|url/.test(bg)?bg:null, bd, 30, col); return cache[key]={t, ar:t._ar, px:(bg?1:0.75)*Math.max(26,(op.iconSize&&op.iconSize[1])||26)};   // las cifras sueltas, algo más pequeñas
}

// fichas: las mismas que en el mapa
function info(html){ $('v3dInfo').innerHTML = `<button class="x" onclick="this.parentNode.innerHTML=''">✕</button>` + html; }
function fichaMarcador(d){ const l=d.l; let c=null;
  const p=l.getPopup && l.getPopup(); if (p){ c=p._content; if (typeof c==='function') c=c(l); }
  if (!c){ const t=l.getTooltip && l.getTooltip(); if (t){ c=t._content; if (typeof c==='function') c=c(l); } }
  if (c instanceof HTMLElement){ info(''); $('v3dInfo').appendChild(c); return; }
  if (c){ info(String(c)); return; }
  const ll=l.getLatLng(); fichaPunto([ll.lat, ll.lng]); }
let obs=null;
function fichaPunto(ll){
  if (typeof showSel!=='function'){ info(`${ll[0].toFixed(6)}, ${ll[1].toFixed(6)}`); return; }
  showSel(ll); const s=$('selInfo'); if (!s) return;
  const copia=()=>info(s.innerHTML); copia();
  if (obs) obs.disconnect(); obs=new MutationObserver(copia); obs.observe(s,{childList:true, subtree:true, characterData:true});   // profundidad, sol, agua… llegan un poco después
}
// en directo: mi barca
let ultYo=0;
function vivo(){ if (!estado || Date.now()-ultYo<1000) return; ultYo=Date.now();
  const f = typeof lastFix!=='undefined' ? lastFix : null; if (!f){ estado.yo.visible=false; return; }
  const p=estado.aXYZ(f[0], f[1], 10*estado.ex); if (!p){ estado.yo.visible=false; return; }
  if (estado.agua && H!==null) p.y=Math.max(p.y, (H-estado.hmin)*estado.ex+4*estado.ex);
  estado.yo.position.copy(p); estado.yo.visible=true; }

export async function abre(){
  const U=creaUI(); U.d.style.display='block'; history.pushState({v3d:1}, '');
  estado=null; UI.renderer.setSize(innerWidth, innerHeight, false); UI.camera.aspect=innerWidth/innerHeight; UI.camera.updateProjectionMatrix();
  await construye(true);
}
export function cierra(){ if (!UI) return; UI.d.style.display='none'; if (obs){ obs.disconnect(); obs=null; } if (typeof hideSel==='function') try{ hideSel(); }catch(e){}
  if (history.state && history.state.v3d) history.back(); }
addEventListener('popstate', ()=>{ if (UI && UI.d.style.display!=='none'){ UI.d.style.display='none'; if (obs){ obs.disconnect(); obs=null; } } });
