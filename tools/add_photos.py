#!/usr/bin/env python3
"""Add photos to the gallery (macOS).

Usage:  python3 tools/add_photos.py /path/to/folder/with/photos

Converts every HEIC, DNG, JPG and PNG in that folder to a web-sized JPEG in photos/
(using the built-in macOS `sips` tool) and adds it to photos/photos.json.
Photos already listed are skipped, so it is safe to run again. Afterwards, open
photos/photos.json and replace each placeholder "alt" with a short description of the photo
(screen readers read it) and add an optional "caption".
"""
import json
import subprocess
import sys
from pathlib import Path

LONG_EDGE = 1800
JPEG_QUALITY = "80"
EXTENSIONS = {".jpg", ".jpeg", ".png", ".heic", ".dng"}

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "photos"
LIST = PHOTOS / "photos.json"


def sips(*args):
    return subprocess.run(["sips", *args], check=True, capture_output=True, text=True).stdout


def dimensions(path):
    out = sips("-g", "pixelWidth", "-g", "pixelHeight", "-g", "orientation", str(path))
    values = {}
    for line in out.splitlines():
        if ":" in line:
            key, _, value = line.strip().partition(":")
            values[key.strip()] = value.strip()
    width, height = int(values["pixelWidth"]), int(values["pixelHeight"])
    orientation = values.get("orientation", "1")
    if orientation.isdigit() and int(orientation) >= 5:  # rotated 90 degrees: swap
        width, height = height, width
    return width, height


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    source = Path(sys.argv[1]).expanduser()
    if not source.is_dir():
        sys.exit(f"Not a folder: {source}")

    PHOTOS.mkdir(exist_ok=True)
    entries = json.loads(LIST.read_text()) if LIST.exists() else []
    known = {entry["src"] for entry in entries}

    files = sorted(p for p in source.iterdir() if p.suffix.lower() in EXTENSIONS and not p.name.startswith("."))
    added = 0
    for file in files:
        name = f"{file.stem.lower().replace(' ', '-')}.jpg"
        src = f"photos/{name}"
        if src in known:
            continue
        target = PHOTOS / name
        sips("-s", "format", "jpeg", "-s", "formatOptions", JPEG_QUALITY, "-Z", str(LONG_EDGE), str(file), "--out", str(target))
        width, height = dimensions(target)
        entries.append({"src": src, "alt": "Photograph by Linu Teresa (replace with a description)", "width": width, "height": height})
        known.add(src)
        added += 1
        print(f"added {src} ({width}x{height})")

    LIST.write_text(json.dumps(entries, indent=2) + "\n")
    print(f"\n{added} added, {len(entries)} in photos/photos.json. Edit the alt text before publishing.")


if __name__ == "__main__":
    main()
