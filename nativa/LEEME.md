# Bass Tracking · app nativa (Android)

Envoltorio nativo (Capacitor) de la misma web publicada en GitHub Pages. Añade:

- **GPS en segundo plano** (servicio en primer plano con notificación fija): el rastro, los avisos de
  poca agua y la guía siguen funcionando con la pantalla apagada o el móvil en el bolsillo.
- **Notificaciones** de los avisos (poca agua, piedras, tormenta, anochecer, hombre al agua) cuando la
  app no está a la vista.

La compila la tarea `.github/workflows/nativa-android.yml` y deja el APK en la versión
«android-latest» del repositorio (pestaña *Releases*). Cada cambio de la web llega solo, sin reinstalar.

iPhone: hace falta una cuenta de desarrollador de Apple (99 €/año) y firmar con un Mac; el mismo
proyecto sirve añadiendo la plataforma `ios`.
