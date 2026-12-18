#!/usr/bin/env bash
# UserPromptSubmit: si el usuario pide analizar un programa/app/web/software de cualquier tipo,
# inyecta contexto obligando a usar la skill reverse-engineer-anything (REA) del paquete REA_Skill.
# No bloquea nunca; sólo añade contexto cuando el patrón coincide. Insensible a tildes y mayúsculas.
set -euo pipefail
entrada="$(cat)"
prompt="$(printf '%s' "$entrada" | jq -r '.prompt // ""' 2>/dev/null | tr '[:upper:]' '[:lower:]' \
  | sed -e 's/á/a/g;s/à/a/g;s/ä/a/g;s/é/e/g;s/è/e/g;s/ë/e/g;s/í/i/g;s/ì/i/g;s/ï/i/g;s/ó/o/g;s/ò/o/g;s/ö/o/g;s/ú/u/g;s/ù/u/g;s/ü/u/g;s/ñ/n/g;s/ç/c/g')"
[ -z "$prompt" ] && exit 0

verbo='analiz|audita|auditar|investig|revis|examin|inspeccion|ingenieria invers|reverse|descompil|decompil|desensambl|disassembl|recuper|crack|desempaquet|unpack|destrip|entender como (funciona|esta hecho|trabaja)'
objeto='programa|aplicacion| app|^app|web|sitio|pagina|software|binari|ejecutabl|\.exe|\.dll|\.apk|\.ipa|\.so|( |^)apk|( |^)ipa|( |^)dll|firmware|bytecode|bundle|wasm|electron| rom|modulo|driver|protocolo|malware|codigo fuente|fuente de'

if printf '%s' "$prompt" | grep -Eq "$verbo" && printf '%s' "$prompt" | grep -Eq "$objeto"; then
  ctx='⚠️ REGLA DEL PROYECTO (obligatoria): el usuario pide analizar/entender un programa, app, web o software. DEBES usar la skill «reverse-engineer-anything» (paquete REA_Skill, en .claude/skills/) mediante la herramienta Skill ANTES de responder o de usar cualquier otra herramienta. Si el objetivo encaja mejor con una skill REA específica (rea-full-code-recovery, rea-binary-disassembly, rea-web-bundle-recovery, rea-mobile-app-recovery, rea-protocol-api-recovery, etc.), invócala. No analices «a mano» saltándote la skill. Si de verdad no aplicara, di explícitamente por qué antes de continuar.'
  jq -n --arg c "$ctx" '{hookSpecificOutput:{hookEventName:"UserPromptSubmit",additionalContext:$c}}'
fi
exit 0
