"""Serve the exported Expo web dist/ directory at /Safenest/ and run the Selenium suite against it."""
import http.server
import os
import subprocess
import sys
import threading
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DIST_DIR = REPO_ROOT / "dist"
PREFIX = "/Safenest"


class PagesStaticHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def translate_path(self, path):
        clean = path.split("?", 1)[0].split("#", 1)[0]
        if clean == PREFIX:
            clean = "/"
        elif clean.startswith(PREFIX + "/"):
            clean = clean[len(PREFIX):]
        else:
            return str(DIST_DIR / "__nonexistent__")

        rel = clean.lstrip("/")
        if not rel:
            return str(DIST_DIR / "index.html")
        candidate = DIST_DIR / rel
        if candidate.is_file():
            return str(candidate)
        html_candidate = DIST_DIR / (rel.rstrip("/") + ".html")
        if html_candidate.is_file():
            return str(html_candidate)
        index_candidate = candidate / "index.html"
        if index_candidate.is_file():
            return str(index_candidate)
        return str(DIST_DIR / "404.html")


def main():
    if not (DIST_DIR / "index.html").is_file():
        print(f"Missing {DIST_DIR / 'index.html'}. Run `npx expo export --platform web --output-dir dist` first.", file=sys.stderr)
        sys.exit(1)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), PagesStaticHandler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    env = os.environ.copy()
    env["BASE_URL"] = f"http://localhost:{port}/Safenest/"
    env["ALLOW_LOCAL_BASE_URL"] = "true"
    env.setdefault("HEADLESS", "true")

    try:
        proc = subprocess.run([sys.executable, "-m", "automation.tests.run_suite"], cwd=str(REPO_ROOT), env=env)
        sys.exit(proc.returncode)
    finally:
        server.shutdown()


if __name__ == "__main__":
    main()
