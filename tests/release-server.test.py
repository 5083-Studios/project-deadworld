"""Disposable local routing and duplicate-listener fixture."""
import importlib.util
import json
from functools import partial
from pathlib import Path
import tempfile
from threading import Thread
from urllib.request import urlopen, Request
from urllib.error import HTTPError
import unittest

spec = importlib.util.spec_from_file_location("serve_release", Path(__file__).resolve().parents[1] / "tools/serve-release.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class ReleaseServerTest(unittest.TestCase):
    def test_routes_and_exclusive_listener(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "releases/latest").mkdir(parents=True)
            (root / "releases/latest/index.html").write_text("launcher")
            (root / "index.html").write_text("root")
            (root / "release-manifests").mkdir()
            (root / "release-manifest.json").write_text(json.dumps({"releaseId": "a"*64}))
            content = root / "release-content" / ("a"*64)
            content.mkdir(parents=True)
            (content / "index.html").write_text("verified bytes")
            handler = partial(module.FreshHandler, directory=temp)
            with module.ExclusiveServer(("127.0.0.1", 0), handler) as server:
                address = server.server_address
                with self.assertRaises(OSError):
                    with module.ExclusiveServer(address, handler):
                        self.fail("Second listener accepted")
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    base = f"http://127.0.0.1:{address[1]}"
                    with urlopen(base + "/releases/invalid/?debug=1") as response:
                        self.assertTrue(response.url.endswith("/releases/latest/index.html?debug=1"))
                        self.assertEqual(response.read(), b"launcher")
                        self.assertEqual(response.headers["Cache-Control"], "no-store")
                    with urlopen(base + "/releases/" + "b"*64 + "/index.html") as response:
                        self.assertEqual(response.read(), b"launcher")
                    with self.assertRaises(HTTPError) as error:
                        urlopen(base + "/release-manifests/" + "b"*64 + ".json")
                    self.assertEqual(error.exception.code, 404)
                    resource = base + "/release-content/" + "a"*64 + "/index.html"
                    with self.assertRaises(HTTPError) as error:
                        urlopen(resource)
                    self.assertEqual(error.exception.code, 403)
                    with urlopen(Request(resource, headers={"X-Deadworld-Release-Download":"1"})) as response:
                        self.assertEqual(response.read(), b"verified bytes")
                finally:
                    server.shutdown()
                    thread.join()


if __name__ == "__main__":
    unittest.main()
