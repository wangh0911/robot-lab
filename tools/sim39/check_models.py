"""Exercise local networks on non-person data and run the cloud planner against a stub."""
from pathlib import Path
import sys
import json
import base64
import io
import time

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import assist39
import Start31


def check():
    stream = io.BytesIO()
    Image.new("RGB", (320, 240)).save(stream, "JPEG")
    start = time.perf_counter()
    assert assist39.face(base64.b64encode(stream.getvalue())) == {"single": False}
    cold = time.perf_counter() - start
    _, model = assist39.models()
    net = cv2.FaceRecognizerSF.create(model, "")
    sample = np.zeros((112, 112, 3), np.uint8)
    t = []
    for _ in range(12):
        start = time.perf_counter()
        features = net.feature(sample)
        assert features.shape == (1, 128) and np.isfinite(features).all()
        t.append((time.perf_counter() - start) * 1000)
    query = "帮我找一下茶叶罐"
    expected = {"steps": ["找到茶叶罐"]}

    def stub(cfg, endpoint, body):
        assert endpoint == "/chat/completions"
        assert body["messages"][-1]["content"] == query
        return json.dumps({"choices": [{"message": {"content": json.dumps(expected)}}]})

    Start31.settings = lambda: dict(key="mock", model="mock")
    Start31.server.cloud = stub
    assert assist39.plan(query) == expected
    report = dict(opencv=cv2.__version__, blankRejected=True, personSamples=0,
                  faceColdStartMs=round(cold * 1000, 2), vectorSize=128,
                  medianZeroInputMs=round(float(np.median(t[2:])), 2),
                  cloudPlanner="mock")
    print(report)
    Path("docs/SIM39/models.json").write_text(json.dumps(report, indent=2)+"\n", newline="\n")


if __name__ == "__main__":
    check()
