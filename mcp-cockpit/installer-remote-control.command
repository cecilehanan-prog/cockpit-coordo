#!/bin/bash
# Installe le MCP « cockpit » pour Claude Code / Remote Control sur ce Mac (lecture seule).
# Double-clic (la 1re fois : clic droit › Ouvrir). Ne touche pas au cockpit.
cd "$(dirname "$0")"
echo ""
echo "=== Installation du MCP Cockpit coordo AESH pour Remote Control ==="
echo ""
if ! command -v node >/dev/null 2>&1; then
  for p in /usr/local/bin /opt/homebrew/bin; do [ -x "$p/node" ] && export PATH="$p:$PATH"; done
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Il manque Node.js sur ce Mac (un petit programme gratuit, nécessaire à Remote Control)."
  echo "La page de téléchargement va s'ouvrir : prends le gros bouton « LTS » (fichier .pkg), installe-le,"
  echo "puis double-clique à nouveau sur ce fichier."
  open "https://nodejs.org/fr/download"
  read -n 1 -s -r -p "Appuie sur une touche pour fermer."
  exit 1
fi
DEST="$HOME/Cockpit-base/serveur"
mkdir -p "$DEST"
cp "serveur/index.mjs" "$DEST/index.mjs" || { echo "Fichier serveur/index.mjs introuvable à côté de ce fichier."; read -n 1 -s -r; exit 1; }
echo "✓ Serveur copié dans $DEST"
CLAUDE=""
for c in claude "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" /usr/local/bin/claude /opt/homebrew/bin/claude; do
  if command -v "$c" >/dev/null 2>&1; then CLAUDE="$(command -v "$c")"; break; fi
done
if [ -z "$CLAUDE" ]; then
  echo "Claude Code n'est pas trouvé sur ce Mac. Demande dans un fil Remote Control :"
  echo "  claude mcp add --scope user cockpit -e COCKPIT_EXPORTS=\"$HOME/Downloads\" -e COCKPIT_BASE=\"$HOME/Cockpit-base\" -- \"$(command -v node)\" \"$DEST/index.mjs\""
  read -n 1 -s -r -p "Appuie sur une touche pour fermer."
  exit 1
fi
"$CLAUDE" mcp remove --scope user cockpit >/dev/null 2>&1
"$CLAUDE" mcp add --scope user cockpit -e COCKPIT_EXPORTS="$HOME/Downloads" -e COCKPIT_BASE="$HOME/Cockpit-base" -- "$(command -v node)" "$DEST/index.mjs" \
  && echo "✓ MCP « cockpit » ajouté à Claude Code (toutes les sessions, Remote Control compris)."
echo ""
echo "C'est fini. Dans le cockpit : « Données & exports › Exporter JSON », puis demande à Claude : « État de la base cockpit ? »"
read -n 1 -s -r -p "Appuie sur une touche pour fermer."
