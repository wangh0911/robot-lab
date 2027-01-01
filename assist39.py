"""Optional integrations. No microphone/camera access on startup."""
import sys
import json
import base64
from pathlib import Path
import hashlib
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent / "state"
MODELS = {
    "face_detection_yunet_2023mar.onnx": ("face_detection_yunet", "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"),
    "face_recognition_sface_2021dec.onnx": ("face_recognition_sface", "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"),
}


def models(download=False):
    paths = []
    for name, (folder, sha) in MODELS.items():
        path = ROOT / name
        if download and not path.exists():
            url = "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/" + folder + "/" + name
            data = urlopen(url, timeout=90).read(40000000)
            if hashlib.sha256(data).hexdigest() != sha:
                raise ValueError("Unexpected model version")
            ROOT.mkdir(exist_ok=True)
            path.write_bytes(data)
        if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            raise ValueError("Bad model")
        paths.append(str(path))
    return paths


def face(jpeg):
    import cv2
    import numpy as np
    from PIL import Image
    from io import BytesIO
    detector, recognizer = models()
    data = base64.b64decode(jpeg, validate=True)
    im = Image.open(BytesIO(data))
    if im.format != "JPEG" or max(im.size) > 800:
        raise ValueError("Bad image")
    img = cv2.cvtColor(np.asarray(im.convert("RGB")), cv2.COLOR_RGB2BGR)
    detect = cv2.FaceDetectorYN.create(detector, "", im.size, .85)
    match = cv2.FaceRecognizerSF.create(recognizer, "")
    faces = detect.detect(img)[1]
    if faces is None or len(faces) != 1 or min(faces[0, 2:4]) < 70:
        return {"single": False}
    vector = match.feature(match.alignCrop(img, faces[0])).flatten()
    return {"single": True, "vector": (vector / np.linalg.norm(vector)).tolist()}


def plan(text):
    import Start31 as bridge
    cfg = bridge.settings()
    if not cfg["key"]:
        raise ValueError("No key")
    rule = """只将中文家庭请求改写成一个 JSON 对象 {"steps":["找到茶叶罐","把茶叶罐送到书房"]}。
最多8步，保留用户物品原名，不得自行增加任务。每步只允许 找到物品、把物品送到地点、整理桌面、回客厅、全屋建图、回桩、跟我走。
地点限客厅、书房、卧室、厨房。禁止代码、坐标、直接控制、否定和条件句。无法确定返回空数组。"""
    body = dict(model=cfg["model"], temperature=0, max_tokens=500, stream=False,
                messages=[dict(role="system", content=rule), dict(role="user", content=text)])
    result = json.loads(bridge.server.cloud(cfg, "/chat/completions", body))
    return json.loads(result["choices"][0]["message"]["content"])


if __name__ == "__main__":
    op = sys.argv[1]
    if op == "install":
        models(True)
        print("Verified both OpenCV Zoo models")
    elif op in ("face", "plan"):
        q = json.load(sys.stdin)
        print(json.dumps(face(q["jpeg"]) if op == "face" else plan(q["text"])))
    else:
        sys.exit(2)
