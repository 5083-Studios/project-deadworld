"""Local release server URL regressions; no server or browser required."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location(
    "serve_release", Path(__file__).resolve().parents[1] / "tools" / "serve-release.py"
)
server = importlib.util.module_from_spec(spec)
spec.loader.exec_module(server)


class LauncherUrlTests(unittest.TestCase):
    def test_original_urls(self):
        self.assertEqual(server.launcher_url(8000), "http://127.0.0.1:8000/")
        self.assertEqual(server.launcher_url(8000, True), "http://127.0.0.1:8000/?debug=1")

    def test_all_presets(self):
        expected = {
            1: "xrPerf=1",
            2: "xrPerf=1&xrScale=0.8",
            3: "xrPerf=1&xrScale=0.7",
            4: "xrPerf=1&xrScale=0.8&xrFoveation=1",
        }
        for preset, query in expected.items():
            for debug in (False, True):
                with self.subTest(preset=preset, debug=debug):
                    self.assertEqual(
                        server.launcher_url(8765, debug, preset),
                        "http://127.0.0.1:8765/?" + ("debug=1&" if debug else "") + query,
                    )

    def test_invalid_preset(self):
        with self.assertRaises(KeyError):
            server.launcher_url(8000, xr_preset=5)


if __name__ == "__main__":
    unittest.main()
