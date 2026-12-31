import json
import tempfile
from pathlib import Path
import threading
import unittest
import urllib.request
import wave
from unittest.mock import patch
import server


class LabTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        cls.url = f"http://127.0.0.1:{cls.http.server_port}"
        threading.Thread(target=cls.http.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.http.shutdown()
        cls.http.server_close()

    def post(self, name, data, origin=None):
        req = urllib.request.Request(self.url + "/api/" + name, data,
                                     {"Origin": origin or self.url})
        with urllib.request.urlopen(req) as res:
            return res.read()

    def test_private_files(self):
        for path in ["/cloud.local.json", "/../server.py", "/models/test.wav"]:
            with self.assertRaises(urllib.error.HTTPError) as err:
                urllib.request.urlopen(self.url + path)
            self.assertEqual(err.exception.code, 404)
        with self.assertRaises(urllib.error.HTTPError) as err:
            self.post("chat", b"{}", "https://example.invalid")
        self.assertEqual(err.exception.code, 403)

    def test_map_archive(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(server, "MAP_FILE", Path(tmp) / "state" / "map.json"):
            with urllib.request.urlopen(self.url + "/api/map") as result:
                self.assertIsNone(json.load(result)["map"])
            data = dict(version=1, cols=160, rows=108, time=12345, cell=0.05,
                        grid="2" * 160 + "1" * (160 * 107),
                        edges=[[i, 2, 0] for i in range(160)])
            body = json.dumps(data).encode()
            with self.assertRaises(urllib.error.HTTPError) as err:
                self.post("map", body, "https://example.invalid")
            self.assertEqual(err.exception.code, 403)
            self.assertTrue(json.loads(self.post("map", body))["ok"])
            for change in [dict(grid="x"), dict(edges=[[0, 1, 333]] * 100), dict(pose=[1, 2, 3]),
                           dict(version=2), dict(edges=[[0, 1, 99000]] + data["edges"][1:])]:
                with self.assertRaises(urllib.error.HTTPError) as err:
                    self.post("map", json.dumps(data | change).encode())
                self.assertEqual(err.exception.code, 400)
            # Port changes must not affect a map saved in the project.
            with server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as fresh:
                threading.Thread(target=fresh.serve_forever, daemon=True).start()
                try:
                    with urllib.request.urlopen(f"http://127.0.0.1:{fresh.server_port}/api/map") as result:
                        self.assertEqual(json.load(result)["map"], data)
                finally:
                    fresh.shutdown()
            server.MAP_FILE.write_text("{}", encoding="utf-8")
            with self.assertRaises(urllib.error.HTTPError) as err:
                urllib.request.urlopen(self.url + "/api/map")
            self.assertEqual(err.exception.code, 422)

    @patch("server.config", return_value=dict(chat="v", asr="a", tts="t", voice="x", key="secret"))
    @patch("server.cloud")
    def test_provider_contract(self, provider, cfg):
        with urllib.request.urlopen(self.url + "/api/status") as result:
            self.assertNotIn(b"secret", result.read())
        provider.return_value = json.dumps(dict(choices=[dict(message=dict(content="前进"))])).encode()
        args = dict(text="图像是什么", image="data:image/jpeg;base64,/9j/",
                    history=[dict(role="user", content="上句话")])
        res = json.loads(self.post("chat", json.dumps(args).encode()))
        self.assertEqual(res, {"text": "前进"})
        self.assertEqual(provider.call_args.args[1], "/chat/completions")
        payload = provider.call_args.args[2]
        self.assertEqual(len(payload["messages"]), 3)
        self.assertEqual(payload["messages"][-1]["content"][-1]["type"], "image_url")
        provider.return_value = b'{"text":"OK"}'
        self.assertEqual(json.loads(self.post("asr", bytes(80)))["text"], "OK")
        self.assertIn(b"RIFF", provider.call_args.args[2])
        provider.return_value = b"mock mp3"
        self.assertEqual(self.post("tts", b'{"text":"hi"}'), b"mock mp3")
        self.assertEqual(provider.call_args.args[1], "/audio/speech")
        provider.side_effect = TimeoutError()
        with self.assertRaises(urllib.error.HTTPError) as err:
            self.post("chat", json.dumps(args).encode())
        self.assertEqual(err.exception.code, 503)

    @unittest.skipUnless(server.vosk and server.MODEL.exists() and
                         (server.ROOT / "models/test.wav").exists(), "optional offline speech")
    def test_offline_audio(self):
        with wave.open("models/test.wav") as f:
            audio = f.readframes(f.getnframes())
        words = json.loads(self.post("listen", audio))["text"]
        self.assertRegex(words, "^小[丽砾力]前进$")


if __name__ == "__main__":
    unittest.main()
