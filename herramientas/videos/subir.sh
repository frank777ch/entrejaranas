#!/usr/bin/env bash
# Prepara un video para la web (720p, ~2,3 Mbps, empieza a reproducirse sin bajarse entero)
# y lo sube al bucket de R2 «entrejaranas-videos». El sitio lo sirve en /videos/<nombre>.mp4.
#
# Uso:  herramientas/videos/subir.sh "ruta/al/original.mp4" nombre-del-archivo
#       (nombre: minúsculas, números y guiones, sin .mp4; p. ej. documental-6-nombre)
# Luego, en el .md del documental o taller:  video: /videos/nombre-del-archivo.mp4
#
# Necesita ffmpeg y la sesión de wrangler (npx wrangler login).
# El ffmpeg de Fedora no trae libx264: se usa libopenh264.
set -euo pipefail
[ $# -eq 2 ] || { sed -n '5,7p' "$0"; exit 1; }
origen=$1; nombre=$2
[[ $nombre =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "Nombre no válido: solo minúsculas, números y guiones"; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
if ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libx264; then cod=(-c:v libx264 -preset slow -crf 23)
else cod=(-c:v libopenh264 -profile:v high -b:v 2300k); fi
ffmpeg -nostdin -loglevel error -i "$origen" -vf "scale=-2:'min(720,ih)'" "${cod[@]}" -maxrate 2500k -bufsize 5000k -g 60 \
  -c:a aac -b:a 128k -movflags +faststart "$tmp/$nombre.mp4"
echo "Listo para subir: $(du -m "$tmp/$nombre.mp4" | cut -f1) MB"
cd "$(dirname "$0")/../.."
npx wrangler r2 object put "entrejaranas-videos/$nombre.mp4" --file "$tmp/$nombre.mp4" \
  --content-type video/mp4 --cache-control "public, max-age=604800" --remote
echo "En el .md:  video: /videos/$nombre.mp4"
