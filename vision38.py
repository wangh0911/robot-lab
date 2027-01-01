"""One-shot local vision adapter. No credentials are passed on the command line."""
import base64
import io
import json
import sys

import Start31 as bridge


def run():
    if "--status" in sys.argv:
        return bridge.status()
    from PIL import Image
    cfg = bridge.settings()
    if not cfg["key"]:
        raise ValueError("not configured")
    q = json.loads(sys.stdin.buffer.readline(1200))["query"]
    pixels = sys.stdin.buffer.read(640 * 400 * 4)
    image = Image.frombytes("RGBA", (640, 400), pixels).convert("RGB")
    jpeg = io.BytesIO()
    image.save(jpeg, "JPEG", quality=92)
    data = "data:image/jpeg;base64," + base64.b64encode(jpeg.getvalue()).decode()
    body = bridge.payload({"image": data, "query": q}, cfg["model"])
    return bridge.parse(bridge.server.cloud(cfg, "/chat/completions", body))


if __name__ == "__main__":
    try:
        print(json.dumps(run(), ensure_ascii=True))
    except Exception:
        sys.exit(2)
