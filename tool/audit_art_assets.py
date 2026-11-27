"""Inventory existing tracked art and map dynamic Flutter and Godot consumers.

Run from any directory: python3 tool/audit_art_assets.py (requires Pillow).
"""
import hashlib
import io
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "7409a03"
PHASES = ("dawn", "morning", "noon", "afternoon", "sunset", "night")
SUFFIXES = {".png", ".ico", ".webp", ".jpg", ".jpeg", ".gif", ".svg", ".avif"}


def snapshot(path):
    return subprocess.check_output(["git", "show", f"{BASELINE}:{path}"], cwd=ROOT)


def assets():
    spec = snapshot("pubspec.yaml").decode()
    bundle = re.findall(r"^    - (assets/\S+)$", spec, re.M)
    atlas = snapshot("lib/sprite_atlas.g.dart").decode()
    frames = {
        path: poses.count("SpriteFrame(")
        for path, poses in re.findall(r"'([^']+)':\s*SpriteSheet\((.*?)\n  \),", atlas, re.S)
    }
    model = snapshot("lib/scene_model.dart").decode()
    catalog = model.split("extension HabitatObjectCatalog", 1)[1].split("\n}\n", 1)[0]
    objects = {
        kind: re.findall(r"id: '([^']+)'", block)
        for kind, block in re.findall(r"HabitatKind\.(\w+) => const \[(.*?)\n          \],", catalog, re.S)
    }
    tracked = subprocess.check_output(
        ["git", "ls-tree", "-rz", "--name-only", BASELINE], cwd=ROOT
    ).decode().split("\0")
    tracked = set(tracked)
    for path in sorted(tracked):
        file = ROOT / path
        if file.suffix.lower() not in SUFFIXES:
            continue
        relative = path.removeprefix("godot/")
        stem = file.stem
        parts = Path(relative).parts
        flutter = not path.startswith("godot/") and any(
            path == item or item.endswith("/") and str(file.parent.relative_to(ROOT)) + "/" == item
            for item in bundle
        )
        dependencies = ["pubspec.yaml"] if flutter else []
        count = frames.get(relative, 1)
        prop_ids = []
        if not path.startswith(("assets/", "godot/assets/")):
            category, status = "platformBranding", "outsideGameplay"
            frequency, strategy = "platform dependent", "Preserve platform launchers and branding"
            provider = path.split("/")[0]
            dependencies.extend({
                "android": ["AndroidManifest.xml", "launch_background.xml"],
                "ios": ["Assets.xcassets/*/Contents.json", "LaunchScreen.storyboard"],
                "macos": ["AppIcon.appiconset/Contents.json"],
                "web": ["web/index.html", "web/manifest.json"],
                "windows": ["windows/runner/Runner.rc"],
            }.get(provider, []))
        elif "/sprites/" in relative:
            category, status = "character", "artReference"
            frequency, strategy = "none", "Rebuild with procedural mesh, shared rig and packed poses"
            if flutter:
                status = "flutterRuntime"
                frequency = "once per stage change while scene is mounted"
                dependencies.extend(("lib/pet_animation.dart", "lib/sprite_atlas.g.dart", "tool/generate_sprite_atlas.py"))
            elif "/interactions/" in relative:
                status, count = "superseded", 12
            elif "/generated/" in relative:
                count = 4
            elif stem == "zapagotchi-turnaround-source":
                count = 3
        elif "/fx/" in relative:
            category, status = "effect", "artReference"
            frequency = "none"
            strategy = "Compile transient effects and render reactive weather with bounded particles"
            if flutter:
                status, frequency = "flutterRuntime", "once per mounted scene"
                dependencies.append("lib/pixel_habitat_scene.dart")
            else:
                dependencies.append("lib/scene_rendering.dart (design reference)")
        elif "/objects/" in relative or stem == "interaction-foreground":
            category, status = "prop", "flutterRuntime" if flutter else "superseded"
            frequency = "once per habitat selection" if flutter else "none"
            strategy = "Compile individual props with shared ramps, preserve model anchors and hit bounds"
            key = re.sub(r"-([a-z])", lambda match: match[1].upper(), stem)
            prop_ids = objects.get(key, [])
            if flutter:
                dependencies.extend(("lib/scene_model.dart", "lib/scene_layout.dart", "lib/pixel_habitat_scene.dart"))
        elif "/habitats/" in relative:
            category, status = "habitat", "flutterRuntime" if flutter else "artReference"
            frequency = "once per habitat or phase selection" if flutter else "none"
            strategy = "Compile habitat-specific layers and combine shared lighting at runtime"
            if stem == "habitats-sheet":
                count = 4
            if flutter:
                dependencies.extend(("lib/scene_model.dart", "lib/pixel_habitat_scene.dart"))
        else:
            category, status = "brandingReference", "outsideGameplay"
            frequency, strategy = "none", "Preserve as identity reference for the rig and launch art"

        if path.startswith("godot/") and (
            parts[2:5] == ("habitats", "hd2d", "forest") and stem in PHASES
            or "/sprites/sheets/" in relative
            or "/sprites/interactions30/" in relative
            or relative.endswith("/objects/forest.png")
            or stem in ("teleport-burst", "ninja-dust")
        ):
            status = "godotRuntime"
            frequency = "on selection or action in the isolated prototype"
            dependencies.append("godot/scripts/habitat_controller.gd")
        elif path.startswith("godot/"):
            status = "godotUnused"
            frequency = "none"
            if path + ".import" in tracked:
                dependencies.append(path + ".import")

        content = snapshot(path)
        with Image.open(io.BytesIO(content)) as image:
            width, height = image.size
            has_alpha = "A" in image.getbands() or "transparency" in image.info
            used_alpha = has_alpha and image.convert("RGBA").getchannel("A").getextrema()[0] < 255
            actual_frames = getattr(image, "n_frames", 1)
            fmt = image.format
        yield {
            "path": path, "category": category, "usage": status, "format": fmt,
            "width": width, "height": height, "bytes": len(content),
            "hasAlpha": has_alpha, "hasTransparentPixels": used_alpha,
            "rgbaBytes": width * height * 4, "frames": max(count, actual_frames),
            "frequency": frequency, "dependencies": dependencies, "propIds": prop_ids,
            "generation": {
                "habitat": "offline+runtime-lighting",
                "character": "offline",
                "prop": "offline+runtime-composition",
                "effect": "offline+runtime-simulation",
            }.get(category, "outsideScope"),
            "reuse": {
                "habitat": "material ramps, scene layers, lighting",
                "character": "stage rig and poses",
                "prop": "materials and layered sprites",
                "effect": "shared transient textures and pooled particles",
            }.get(category),
            "migration": strategy, "sha256": hashlib.sha256(content).hexdigest(),
        }


def main():
    rows = list(assets())
    index = defaultdict(list)
    for row in rows:
        index[row["sha256"]].append(row["path"])
    for row in rows:
        row["duplicates"] = [path for path in index[row["sha256"]] if path != row["path"]]
    output = ROOT / "docs/art-engine/ASSET_INVENTORY.json"
    records = ",\n".join("    " + json.dumps(row, ensure_ascii=False) for row in rows)
    output.write_text('{\n  "schemaVersion": 1,\n  "artwork": [\n' + records + '\n  ]\n}\n')
    print(f"{len(rows)} entries → {output.relative_to(ROOT)}")
    for status in sorted({row["usage"] for row in rows}):
        group = [row for row in rows if row["usage"] == status]
        print(status, len(group), sum(row["bytes"] for row in group))


if __name__ == "__main__":
    main()
