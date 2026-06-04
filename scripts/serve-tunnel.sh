#!/usr/bin/env bash
# Build the app and serve it over an ngrok HTTPS tunnel in a split tmux window,
# so you can (re)install / update the PWA on your phone.
#
#   ./scripts/serve-tunnel.sh [port]      (default port 4173)
#   npm run phone
#
# Left pane = vite preview, right pane = ngrok (its forwarding URL is the one to
# open on the phone). Ctrl-b then d detaches; Ctrl-c in a pane stops that server.
set -euo pipefail

PORT="${1:-4173}"
SESSION="budget"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

command -v tmux >/dev/null  || { echo "tmux not found — install it (e.g. sudo apt install tmux)"; exit 1; }
command -v ngrok >/dev/null || { echo "ngrok not found — install it and run 'ngrok config add-authtoken <token>'"; exit 1; }

echo "Building…"
( cd "$DIR" && npm run build )

# Optional: set NGROK_DOMAIN to your reserved ngrok domain (the free plan includes one) for a
# STABLE url — same origin every run, so the installed PWA updates in place and keeps its data.
# Random url otherwise (fine for a one-off install, but each run is a new, empty origin).
if [ -n "${NGROK_DOMAIN:-}" ]; then
  NGROK_CMD="ngrok http --url 'https://$NGROK_DOMAIN' $PORT"
else
  NGROK_CMD="ngrok http $PORT"
fi

# `exec $SHELL` keeps the pane open after the server stops, so you can see errors / rerun.
PREVIEW="cd '$DIR' && npm run preview -- --port $PORT; exec \$SHELL"
TUNNEL="cd '$DIR' && $NGROK_CMD; exec \$SHELL"

if [ -n "${TMUX:-}" ]; then
  # Already inside tmux → open a new split window in the current session.
  tmux new-window -n "$SESSION" "$PREVIEW"
  tmux split-window -h "$TUNNEL"
  tmux select-layout even-horizontal
else
  # Standalone → fresh detached session with two side-by-side panes, then attach.
  tmux kill-session -t "$SESSION" 2>/dev/null || true
  tmux new-session -d -s "$SESSION" "$PREVIEW"
  tmux split-window -h -t "$SESSION" "$TUNNEL"
  tmux select-layout -t "$SESSION" even-horizontal
  tmux attach -t "$SESSION"
fi
