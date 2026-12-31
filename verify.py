"""Run all reproducible simulations with no external services."""
from importlib.util import find_spec
import os
import subprocess
import sys
import threading
import tempfile
from pathlib import Path
import server


def check(*args):
    print("\n>>>", *args, flush=True)
    subprocess.run(args, check=True)


def main():
    os.chdir(Path(__file__).resolve().parent)
    check("node", "tools/board08.mjs")
    check(sys.executable, "-X", "utf8", "firmware/sim09/flash.py", "--check")
    check(sys.executable, "-X", "utf8", "firmware/sim10/flash.py", "--check")
    check("node", "--test", "tests/lab23.test.mjs", "tests/lab22.test.mjs", "tests/lab21.test.mjs", "tests/lab20.test.mjs", "tests/lab19.test.mjs", "tests/lab18.test.mjs", "tests/review17.test.mjs", "tests/rig16.test.mjs", "tests/assembly15.test.mjs", "tests/courier14.test.mjs", "tests/house13.test.mjs", "tests/motion12.test.mjs", "tests/drive11.test.mjs", "tests/sim10.test.mjs", "tests/sim09.test.mjs", "tests/robot.test.mjs", "tests/physics.test.mjs", "tests/delivery.test.mjs", "tests/slam.test.mjs", "tests/hardware.test.mjs", "tests/controller.test.mjs")
    check(sys.executable, "-X", "utf8", "-m", "unittest", "discover", "-s", "tests", "-v")
    if find_spec("unicorn") and find_spec("elftools"):
        check(sys.executable, "-X", "utf8", "tools/verify-arm.py")
        check(sys.executable, "-X", "utf8", "tools/verify-arm.py", "--bench")
    else:
        print("ARM replay skipped. Optional packages in firmware/requirements.txt.")
    # Never use a user's real cloud credentials during validation.
    server.config = lambda: {}
    server.Handler.log_message = lambda *_: None
    with tempfile.TemporaryDirectory() as tmp, server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as http:
        server.MAP_FILE = Path(tmp) / "test-map.json"
        os.environ["LAB_TEMP_MAP"]="1"
        os.environ["LAB_URL"] = f"http://127.0.0.1:{http.server_port}/"
        threading.Thread(target=http.serve_forever, daemon=True).start()
        try:
            check("node", "tests/browser.mjs")
            check("node", "tests/workshop.mjs")
            check("node", "tests/rendering.mjs")
            check("node", "tests/vision.mjs")
            check("node", "tests/vision.mjs", "--cpu")
            check("node", "tests/vision.mjs", "--slam")
            check("node", "tests/vision.mjs", "--slam", "--cpu")
            check("node", "tests/dispatch.mjs")
            check("node", "tests/dispatch.mjs", "--vision")
            if server.vosk and server.MODEL.exists() and Path("models/test.wav").exists():
                check("node", "tests/voice.mjs")
            else:
                print("跳过离线语音，缺少 Vosk、模型或测试音频。")
            check("node", "tests/mapping-ui.mjs")
            check("node", "tests/hardware-vision.mjs", "--cpu")
            check("node", "tests/hardware-vision.mjs")
            check("node", "tests/hardware-ui.mjs")
            check("node", "tests/vision.mjs", "--slam", "--mcu")
            check("node", "tests/vision.mjs", "--slam", "--mcu", "--cpu")
            check("node", "tests/hardware-vision.mjs", "--mcu")
            check("node", "tests/hardware-vision.mjs", "--mcu", "--cpu")
            check("node", "tests/controller-ui.mjs", "--cpu")
            check("node", "tests/controller-ui.mjs")
            check("node", "tests/vision.mjs", "--slam", "--bench")
            check("node", "tests/vision.mjs", "--slam", "--bench", "--cpu")
            check("node", "tests/board08.mjs")
            check("node", "tests/bench09-ui.mjs")
            check("node", "tests/bench10-ui.mjs")
            check("node", "tests/drive11-ui.mjs")
            check("node", "tests/motion12-ui.mjs")
            check("node", "tests/home13-ui.mjs")
            check("node", "tests/dispatch14-ui.mjs")
            check("node", "tests/assembly15-ui.mjs")
            check("node", "tests/test16-ui.mjs")
            check("node", "tests/review17-ui.mjs")
            check("node", "tests/lab18-ui.mjs")
            check("node", "tests/lab19-ui.mjs")
            check("node", "tests/lab20-ui.mjs")
            check("node", "tests/lab21-ui.mjs")
            check("node", "tests/lab22-ui.mjs")
            check("node", "tests/lab23-ui.mjs")
        finally:
            http.shutdown()
    print("\n已执行的仿真验收全部通过。真实云服务和硬件未参与本次测试。")


if __name__ == "__main__":
    main()


