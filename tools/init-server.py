"""Windows developer launcher; keep cmd.exe out of the running workflow."""
import argparse
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
from uuid import uuid4


ROOT = Path(__file__).resolve().parent.parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--debug", action="store_true")
    args = parser.parse_args()
    os.chdir(ROOT)

    print("\nProject Deadworld - XR performance presets", flush=True)
    print("1. Full resolution (baseline)")
    print("2. 80% resolution")
    print("3. 70% resolution")
    print("4. 80% resolution + maximum supported foveation", flush=True)
    preset = subprocess.run(
        ["choice.exe", "/c", "1234", "/n", "/m", "Choose a preset [1-4]: "]
    ).returncode
    if preset == 0:
        return 0
    if preset not in range(1, 5):
        raise RuntimeError("Preset selection failed.")

    release = ROOT.parent / "deadworld-release"
    while release.exists():
        release = ROOT.parent / f"deadworld-release-{uuid4().hex}"
    node = shutil.which("node")
    if node is None:
        raise RuntimeError("Node.js was not found on PATH.")
    print(f"Building Project Deadworld in {release}...", flush=True)
    record = ROOT.parent / ".deadworld-release-publication"
    expected_previous = record.read_text(encoding="utf-8").strip() if record.is_file() else ""
    command = [node, "tools/build-release.mjs", str(release)]
    if expected_previous:
        previous = Path(expected_previous).resolve()
        if previous.parent != ROOT.parent or not (previous.name == "deadworld-release" or previous.name.startswith("deadworld-release-")):
            raise RuntimeError("Invalid previous local publication path")
        command += ["--retain-from", str(previous)]
    subprocess.run(command, check=True)

    print("Starting the local server on port 8000...")
    print("Close this window or press Ctrl+C to stop the server.", flush=True)
    # Run the server in this Python process so no batch interpreter is waiting.
    server_script = ROOT / "tools" / "serve-release.py"
    sys.argv = [str(server_script), str(release), "--port", "8000",
                "--open-browser", "--xr-preset", str(preset), "--publication-record", str(record),
                "--expected-previous", expected_previous]
    if args.debug:
        sys.argv.append("--debug")
    runpy.run_path(str(server_script), run_name="__main__")
    return 0


def launch():
    try:
        return main()
    except KeyboardInterrupt:
        return 0
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"\nBuild or server startup failed: {error}", file=sys.stderr)
    except SystemExit as error:
        if error.code in (None, 0):
            return 0
        print("\nBuild or server startup failed.", file=sys.stderr)
    try:
        input("Press Enter to close...")
    except (KeyboardInterrupt, EOFError):
        pass
    return 1


if __name__ == "__main__":
    sys.exit(launch())
