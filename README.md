# Pavi Tamil — Tamil transcription studio

The GitHub Pages site is a static front end. The same studio can run on your Mac with the original SraVaani pipeline and process uploaded recordings automatically. No cloud subscription or paid API is required. Your Mac must be running for its local engine to work.

## Local automatic transcription

1. Accept the model's gated access conditions at https://huggingface.co/ARTPARK-IISc/SraVaani-1.0 and create a read-only Hugging Face token.
2. Install Git and uv if not already available (https://docs.astral.sh/uv/getting-started/installation/). On a Mac with Homebrew: `brew install uv`.
3. Open Terminal and run:

```bash
cd ~/Downloads
git clone https://github.com/danydrag00-lang/pavi-tamil.git
cd pavi-tamil
bash setup.sh
python3 server.py
```

If already cloned, use `git pull` instead. The first setup downloads the pinned upstream transcription project, Python 3.12 environment and model (roughly 2.4 GB or more). Read and review the upstream code and custom model code before executing it. Sign in privately with the Hugging Face CLI. Do not put your token in GitHub or the browser UI. The setup script deliberately stops if dependencies or authentication fail.

4. Open http://127.0.0.1:8768/ in Chrome, select a video (up to 512 MB), click Transcribe recording, and wait. Review and download Tamil, Tanglish, subtitle and word timing files.
5. For subsequent sessions, run only `python3 server.py` from this repository folder. Stop with Ctrl+C.

The local server listens on loopback only and accepts same-origin requests. The public GitHub site links to the local studio; it cannot execute your Mac's model itself. Original media and generated files are deleted from temporary storage on normal job completion/failure; results remain in memory until another job or process exit. If interrupted abnormally, inspect and delete old pavi-job-* directories under .pavi-private. No Hugging Face token belongs in the website. The upstream model uses trusted custom code, and recognition accuracy must be checked.

## Alternative: manual online workflow

Open the exact notebook in [Colab](https://colab.research.google.com/github/danydrag00-lang/pavi-tamil/blob/main/Pavi_Tamil_Online.ipynb). Follow the cells, download outputs, unzip them and import SRT, TXT or JSON into the editor. Colab's free tier does not serve as an external website backend.

## GitHub Pages

Settings → Pages → Deploy from a branch → main → / (root). Only public site assets are served by GitHub Pages; Python runs on your Mac. Never upload user recordings, results, credentials or model caches to this repository.

Original project: https://github.com/namitha393/tamil-transcribe. Model: https://huggingface.co/ARTPARK-IISc/SraVaani-1.0. The local server and website are independent wrappers; neither includes upstream source code nor model weights.
