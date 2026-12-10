/* Bass Tracking · solo dentro de la app nativa (Capacitor, Android): GPS en segundo plano y notificaciones.
   En el navegador normal no hace nada. */
(function(){
  const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const BG = C.registerPlugin('BackgroundGeolocation'), LN = C.registerPlugin('LocalNotifications');
  const watchers = {}; let n = 1;
  navigator.geolocation.watchPosition = function(ok, ko){
    const id = n++;
    BG.addWatcher({ backgroundTitle:'Bass Tracking en el agua', backgroundMessage:'GPS, rastro y avisos de poca agua activos',
                    requestPermissions:true, stale:false, distanceFilter:0 },
      (loc, err)=>{
        if (err){ if (err.code==='NOT_AUTHORIZED' && confirm('Bass Tracking necesita la ubicación «Permitir todo el tiempo» para avisarte con la pantalla apagada. ¿Abrir ajustes?')) BG.openSettings(); ko && ko({code:1, message:err.message}); return; }
        if (!loc) return;
        ok({coords:{latitude:loc.latitude, longitude:loc.longitude, accuracy:loc.accuracy, speed:loc.speed, heading:loc.bearing, altitude:loc.altitude}, timestamp:loc.time||Date.now()});
        try{ window.btDebug && window.btDebug.vigilaAgua && window.btDebug.vigilaAgua(); }catch(e){}   // con la pantalla apagada los temporizadores se frenan
      }).then(w=>{ watchers[id]=w; });
    return id;
  };
  navigator.geolocation.clearWatch = function(id){ const w=watchers[id]; if (w) BG.removeWatcher({id:w}); delete watchers[id]; };
  LN.requestPermissions().catch(()=>{});
  let nid = 1;
  window.btNotify = (title, body)=>{ LN.schedule({notifications:[{id:nid++, title, body, schedule:{at:new Date(Date.now()+300)}}]}).catch(()=>{}); };
  document.documentElement.classList.add('nativa');
})();
