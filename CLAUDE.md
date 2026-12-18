# Proyecto Bass Tracking (Caspe/Mequinenza y Jándula)

PWA de pesca de black bass. Repo servido por GitHub Pages. Responde a Antonio en español.

## Regla obligatoria: análisis de software → usa REA

Siempre que se pida **analizar, auditar, investigar, revisar, hacer ingeniería inversa,
decompilar, desensamblar, desempaquetar o recuperar el código** de un **programa,
aplicación, web, binario, APK/IPA, firmware, bundle, protocolo o software de cualquier
tipo**, usa **primero** la skill `reverse-engineer-anything` (paquete REA_Skill, instalado
en `.claude/skills/`) a través de la herramienta Skill, antes de responder o de usar otras
herramientas.

- Si el caso encaja mejor con una skill REA específica, úsala: `rea-full-code-recovery`,
  `rea-binary-disassembly`, `rea-web-bundle-recovery`, `rea-mobile-app-recovery`,
  `rea-protocol-api-recovery`, `rea-firmware-iot-extension`, `rea-game-asset-recovery`,
  `rea-database-storage-recovery`, `rea-universal-orchestrator`, entre otras.
- No analices «a mano» saltándote la skill. Si de verdad no procede, di por qué antes de seguir.
- Un hook `UserPromptSubmit` (`.claude/hooks/rea-analizar.sh`) refuerza esta regla
  inyectando el recordatorio automáticamente cuando detecta esa intención.
