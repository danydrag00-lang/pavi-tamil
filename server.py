#!/usr/bin/env python3
"""Pavi Tamil local studio. The speech engine is an opt-in, independently downloaded upstream checkout."""
import json, os, re, shutil, subprocess, sys, tempfile, threading, time, uuid
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, unquote

ROOT = Path(__file__).resolve().parent
PRIVATE = ROOT / ".pavi-private"
ENGINE = PRIVATE / "source"
PYTHON = PRIVATE / "venv" / "bin" / "python"
MODEL = PRIVATE / "model.json"
PORT = 8768
HOST = f"127.0.0.1:{PORT}"
BASE = "http://" + HOST
LIMIT = 512 * 1024 * 1024
EXTS = {".mp4", ".m4a", ".mp3", ".wav", ".ogg", ".opus", ".webm", ".aac", ".flac", ".mov"}
STATIC = {"index.html":"text/html", "style.css":"text/css", "app.js":"text/javascript", "Pavi_Tamil_Online.ipynb":"application/json"}
LOCK = threading.Lock()
JOBS = {}
ACTIVE = None

def model_path():
    try:
        p = Path(json.loads(MODEL.read_text())["path"])
        return p if p.is_dir() and (p / "config.json").is_file() else None
    except (OSError, ValueError, KeyError, TypeError):
        return None

def ready():
    return PYTHON.is_file() and (ENGINE / "pipeline" / "transcribe.py").is_file() and model_path() is not None

def update(job, **kwargs):
    with LOCK:
        JOBS[job].update(kwargs)

def worker(job, folder, media):
    global ACTIVE
    try:
        output=folder/"output"
        output.mkdir()
        runner = """import sys
from pipeline import sravaani
from pipeline.transcribe import main
sravaani.MODEL_ID = sys.argv[1]
main(sys.argv[2:])
"""
        env = os.environ.copy()
        for key in ("HF_TOKEN", "HUGGING_FACE_HUB_TOKEN", "HUGGINGFACEHUB_API_TOKEN"):
            env.pop(key, None)
        env.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", PYTHONUNBUFFERED="1", PYTHONPATH=str(ENGINE))
        update(job, state="processing", message="Loading SraVaani speech model…")
        cmd=[str(PYTHON), "-c", runner, str(model_path()), str(media), "--out", str(output), "--threads", str(max(1, min(8, os.cpu_count() or 2)))]
        tail=[]
        with subprocess.Popen(cmd, cwd=ENGINE, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                              text=True, encoding="utf-8", errors="replace", bufsize=1) as proc:
            for line in proc.stdout:
                line=line.strip()
                if not line: continue
                tail=(tail+[line])[-12:]
                m=re.search(r"(\d+)/(\d+) pieces", line)
                if m and int(m[2]):
                    update(job, progress=min(99, round(int(m[1])*100/int(m[2]))), message=f"Transcribing segment {m[1]} of {m[2]}…")
            code=proc.wait()
        if code:
            raise RuntimeError("SraVaani exited with code "+str(code)+". "+(" ".join(tail)[-1200:]))
        dest=output/(media.stem+"_transcript")
        expected=["tamil.txt","tanglish.txt","subtitles.srt","words.json"]
        result={name:(dest/name).read_text(encoding="utf-8") for name in expected}
        if not result["tamil.txt"].strip() or not json.loads(result["words.json"]):
            raise RuntimeError("No recognisable speech was returned.")
        update(job, state="complete", progress=100, message="Transcription complete. Review the captions before publishing.", result=result)
    except Exception as exc:
        update(job,state="failed",message=str(exc)[:1500])
    finally:
        shutil.rmtree(folder, ignore_errors=True)
        with LOCK:
            ACTIVE=None

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        super().log_message(fmt, *args)
    def reply(self, code, data, kind="application/json"):
        if kind=="application/json":
            data=json.dumps(data,ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type",kind+"; charset=utf-8")
        self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.end_headers()
        self.wfile.write(data)
    def local(self):
        # Reject DNS rebinding, cross-origin requests and cross-site form submissions.
        return self.headers.get("Host") == HOST and self.headers.get("Origin", BASE) == BASE and self.headers.get("Sec-Fetch-Site", "same-origin") in {"same-origin", "none"}
    def do_GET(self):
        if not self.local():
            return self.reply(403,{"error":"Open the studio using "+BASE})
        route=urlparse(self.path).path
        if route=="/api/health":
            with LOCK:
                busy=ACTIVE is not None
            return self.reply(200,{"ready":ready(),"busy":busy,"model":"SraVaani-1.0","limit_bytes":LIMIT})
        if route.startswith("/api/jobs/"):
            job=route.rsplit("/",1)[-1]
            with LOCK:
                data=dict(JOBS[job]) if job in JOBS else None
            return self.reply(200 if data else 404,data or {"error":"Job not found."})
        asset=route.lstrip("/") or "index.html"
        if asset not in STATIC:
            return self.reply(404,{"error":"Not found."})
        return self.reply(200,(ROOT/asset).read_bytes(),STATIC[asset])
    def do_POST(self):
        global ACTIVE
        if not self.local() or self.headers.get("X-Pavi-Request")!="1":
            return self.reply(403,{"error":"Request not from the local studio."})
        if urlparse(self.path).path!="/api/transcribe":
            return self.reply(404,{"error":"Not found."})
        if not ready():
            return self.reply(503,{"error":"SraVaani is not configured. Run setup.sh first."})
        try: length=int(self.headers.get("Content-Length", "0"))
        except ValueError: length=0
        if length<=0 or length>LIMIT:
            return self.reply(413,{"error":"Choose a recording smaller than 512 MB."})
        filename=unquote(self.headers.get("X-Pavi-Filename",""))
        ext=Path(filename).suffix.lower()
        if ext not in EXTS:
            return self.reply(400,{"error":"Unsupported format."})
        with LOCK:
            if ACTIVE:
                return self.reply(409,{"error":"A recording is already being processed."})
            # Keep the latest completed results in memory only.
            for old in list(JOBS):
                if JOBS[old]["state"] in {"complete","failed"}:
                    JOBS.pop(old)
            job=uuid.uuid4().hex
            ACTIVE=job
            JOBS[job]={"state":"uploading","progress":0,"message":"Receiving recording…"}
        folder=None
        try:
            folder=Path(tempfile.mkdtemp(prefix="pavi-job-",dir=PRIVATE))
            media=folder/("recording"+ext)
            self.connection.settimeout(120)
            with media.open("wb") as f:
                remaining=length
                while remaining:
                    part=self.rfile.read(min(1024*1024, remaining))
                    if not part: raise IOError("Upload interrupted.")
                    f.write(part)
                    remaining-=len(part)
            threading.Thread(target=worker,args=(job,folder,media),daemon=True).start()
            return self.reply(202,{"job_id":job})
        except Exception as exc:
            if folder is not None:
                shutil.rmtree(folder,ignore_errors=True)
            update(job,state="failed",message="Upload interrupted.")
            with LOCK: ACTIVE=None
            return self.reply(400,{"error":"Upload interrupted."})

if __name__=="__main__":
    PRIVATE.mkdir(exist_ok=True,mode=0o700)
    print(f"Pavi Tamil: {BASE}\nModel ready: {ready()}\nPress Ctrl+C to stop.")
    ThreadingHTTPServer(("127.0.0.1",PORT),Handler).serve_forever()
