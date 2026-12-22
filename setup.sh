#!/usr/bin/env bash
# Run only on your own computer after reviewing the indicated upstream code.
set -euo pipefail
cd "$(dirname "$0")"
PRIVATE="$PWD/.pavi-private"
mkdir -p "$PRIVATE"
chmod 700 "$PRIVATE"
COMMIT=823611b519c492344608969f41a8029d30eadee9
command -v uv >/dev/null || { echo "Install uv first: https://docs.astral.sh/uv/getting-started/installation/ (or brew install uv)."; exit 1; }
command -v git >/dev/null || { echo "Install Git first."; exit 1; }
echo "The following setup downloads the original project, dependencies and gated model (~2.4 GB or more)."
echo "Review https://github.com/namitha393/tamil-transcribe/tree/$COMMIT and https://huggingface.co/ARTPARK-IISc/SraVaani-1.0."
read -r -p "Continue with the download and installation? [y/N] " reply
[[ "$reply" =~ ^[Yy]$ ]] || exit 1
if [ ! -d "$PRIVATE/source/.git" ]; then
  git clone --no-checkout https://github.com/namitha393/tamil-transcribe.git "$PRIVATE/source"
fi
git -C "$PRIVATE/source" checkout --detach "$COMMIT"
uv venv --allow-existing --python 3.12 "$PRIVATE/venv"
PY="$PRIVATE/venv/bin/python"
uv pip install --python "$PY" -r "$PRIVATE/source/requirements.txt"
echo "Sign in via Hugging Face using a read-only token. Do not save the token in GitHub."
"$PRIVATE/venv/bin/hf" auth login
"$PY" - "$PRIVATE/model.json" <<'PY'
from huggingface_hub import HfApi, snapshot_download
from pathlib import Path
import json, sys
repo="ARTPARK-IISc/SraVaani-1.0"
revision=HfApi().model_info(repo).sha
path=snapshot_download(repo_id=repo,revision=revision)
Path(sys.argv[1]).write_text(json.dumps({"revision":revision,"path":path}))
print("Downloaded model revision:",revision)
print("Review the custom Python code in",path,"before starting transcription.")
PY
echo "Setup complete. Run python3 server.py and open http://127.0.0.1:8768"
