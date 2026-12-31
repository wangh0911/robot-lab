"""Local-only static lab + optional voice and chat adapters. Python 3.10+."""
import argparse
import io
import json
import os
import re
import threading
import tempfile
import urllib.request
import wave
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
MODEL = ROOT / "models/vosk-model-small-cn-0.22"
CONFIG = ROOT / "cloud.local.json"
MAP_FILE = ROOT / "state" / "workshop-map.json"
map_lock = threading.Lock()
os.chdir(ROOT)
try:
    import vosk
    vosk.SetLogLevel(-1)
except (ImportError, OSError):
    vosk = None
lock = threading.Lock()
model = None


def transcribe(pcm):
    global model
    with lock:
        if model is None:
            model = vosk.Model(str(MODEL.relative_to(ROOT)))
        rec = vosk.KaldiRecognizer(model, 16000)
        rec.AcceptWaveform(pcm)
        return json.loads(rec.FinalResult())["text"].replace(" ", "")


def config():
    if not CONFIG.is_file():
        return {}
    data = json.loads(CONFIG.read_text(encoding="utf-8-sig"))
    if not data.get("key") or not data.get("base", "").startswith("https://"):
        return {}
    return data


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def cloud(cfg, path, data, kind="application/json"):
    req = urllib.request.Request(cfg["base"].rstrip("/") + path,
        json.dumps(data).encode() if kind == "application/json" else data,
        {"Authorization": "Bearer " + cfg["key"], "Content-Type": kind})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=25) as res:
        return res.read(4_000_000)


def cloud_asr(cfg, pcm):
    audio = io.BytesIO()
    with wave.open(audio, "wb") as f:
        f.setparams((1, 2, 16000, 0, "NONE", ""))
        f.writeframes(pcm)
    boundary = "LabAudioBoundary"
    data = ('--LabAudioBoundary\r\nContent-Disposition: form-data; name="model"\r\n\r\n'
            + cfg["asr"] + '\r\n--LabAudioBoundary\r\nContent-Disposition: form-data; '
            'name="file"; filename="in.wav"\r\nContent-Type: audio/wav\r\n\r\n').encode()
    data += audio.getvalue() + b"\r\n--LabAudioBoundary--\r\n"
    return json.loads(cloud(cfg, "/audio/transcriptions", data,
        "multipart/form-data; boundary="+boundary))["text"]


def chat(cfg, obj):
    content = [{"type": "text", "text": obj["text"][:500]}]
    if obj.get("image"):
        if not re.fullmatch(r"data:image/jpeg;base64,[A-Za-z0-9+/=]+", obj["image"]):
            raise ValueError()
        content.append({"type": "image_url", "image_url": {"url": obj["image"]}})
    messages = [{"role": "system", "content": "你是小砾，桌面仿真机器人的解说员。简短中文回答。你没有执行任何动作的权限。"}]
    for i in obj.get("history", [])[-6:]:
        if i["role"] in ("user", "assistant"):
            messages.append({"role": i["role"], "content": str(i["content"])[:500]})
    messages.append({"role": "user", "content": content})
    res = cloud(cfg, "/chat/completions", {"model": cfg["chat"], "messages": messages})
    return str(json.loads(res)["choices"][0]["message"]["content"])[:2000]


def validate_map(data):
    """Accept one bounded, versioned sensor grid. No filenames or scene metadata."""
    keys = {"version", "cols", "rows", "cell", "time", "grid", "edges"}
    if (not isinstance(data, dict) or set(data) != keys or data["version"] != 1
            or data["cols"] != 160 or data["rows"] != 108 or data["cell"] != 0.05
            or type(data["time"]) is not int or not 0 < data["time"] < 10**14):
        raise ValueError("map format")
    grid = data["grid"]
    edges = data["edges"]
    if (not isinstance(grid, str) or not re.fullmatch("[012]{17280}", grid)
            or not isinstance(edges, list) or not 28 <= len(edges) <= 17280):
        raise ValueError("grid shape")
    seen = set()
    for edge in edges:
        if (not isinstance(edge, list) or len(edge) != 3
                or not all(type(value) is int for value in edge)):
            raise ValueError("wall data")
        i, axis, coord = edge
        if not (0 <= i < 17280 and grid[i] == "2" and axis in (1, 2) and i not in seen):
            raise ValueError("wall index")
        if abs(coord - ((i % 160 if axis == 1 else i // 160) * 500 + 250)) > 500:
            raise ValueError("wall offset")
        seen.add(i)
    return data


def store_map(data):
    """Write atomically across restarts, including launches on a different port."""
    payload = json.dumps(validate_map(data), separators=(",", ":"))
    with map_lock:
        MAP_FILE.parent.mkdir(exist_ok=True, parents=True)
        tmp = tempfile.NamedTemporaryFile(dir=MAP_FILE.parent, prefix="scan-", delete=False)
        try:
            with tmp:
                tmp.write(payload.encode("utf-8"))
            os.replace(tmp.name, MAP_FILE)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


class LabServer(ThreadingHTTPServer):
    # The CAD, software renderer and navigation modules load concurrently.
    request_queue_size = 64


class Handler(BaseHTTPRequestHandler):
    def reply(self, obj, code=200, kind="application/json"):
        body = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def valid(self):
        return self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

    def do_GET(self):
        if not self.valid():
            return self.reply({}, 403)
        name = urlsplit(self.path).path[1:] or "index.html"
        if name == "api/status":
            try:
                cfg = config()
            except (ValueError, OSError):
                cfg = {}
            return self.reply(dict(maps=True, local=bool(vosk and MODEL.is_dir()),
                                   **{x: bool(cfg.get(x)) for x in ("chat", "tts", "asr")}))
        if name == "api/map":
            try:
                with map_lock:
                    if not MAP_FILE.exists():
                        return self.reply({"map": None})
                    if MAP_FILE.stat().st_size > 650000:
                        raise ValueError()
                    data = validate_map(json.loads(MAP_FILE.read_text(encoding="utf-8")))
                return self.reply({"map": data})
            except (ValueError, OSError, RecursionError):
                return self.reply({"error": "地图存档异常"}, 422)
        path = (WEB / name).resolve()
        ext = {".mjs": "text/javascript", ".js": "text/javascript",
               ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8"}
        if WEB not in path.parents or path.suffix not in ext or not path.is_file():
            return self.reply({}, 404)
        self.reply(path.read_bytes(), kind=ext[path.suffix])

    def do_POST(self):
        if not self.valid() or self.headers.get("Origin") != "http://" + self.headers["Host"]:
            return self.reply({}, 403)
        try:
            n = int(self.headers["Content-Length"])
            if not 0 < n <= 1_500_000:
                return self.reply({}, 413)
            body = self.rfile.read(n)
            if self.path == "/api/map":
                try:
                    store_map(json.loads(body))
                except (ValueError, RecursionError):
                    return self.reply({"error": "无效的地图"}, 400)
                return self.reply({"ok": True})
            if self.path == "/api/listen":
                return self.reply({"text": transcribe(body)})
            cfg = config()
            if self.path == "/api/chat":
                return self.reply({"text": chat(cfg, json.loads(body))})
            if self.path == "/api/asr":
                return self.reply({"text": cloud_asr(cfg, body)})
            if self.path == "/api/tts":
                result = cloud(cfg, "/audio/speech", {"model": cfg["tts"], "input":
                    json.loads(body)["text"][:500], "voice": cfg["voice"], "response_format": "mp3"})
                return self.reply(result, kind="audio/mpeg")
            return self.reply({}, 404)
        except Exception:
            self.reply({"error": "服务不可用，请检查本地模型或云端配置"}, 503)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    with LabServer(("127.0.0.1", args.port), Handler) as http:
        url = f"http://127.0.0.1:{http.server_port}/"
        print(url, flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass

