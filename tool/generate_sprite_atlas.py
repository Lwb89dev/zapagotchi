#!/usr/bin/env python3
"""Generates lib/sprite_atlas.g.dart from the Zapagotchi sprite sheets.

The generated sheets only approximately respect their nominal grids (4x4 for
the main sheets, 10x3 for the interactions): wings, splashes and whole
creatures cross the cell borders, and an interaction row may hold 8 to 12
poses instead of 10. Cropping a uniform grid therefore cuts sprites, shows
slivers of the neighbouring frame and drifts across poses. This tool measures
every frame instead:

* poses are the large connected alpha components; specks (dust, droplets,
  shell fragments) join the nearest pose, touching poses are split at their
  thinnest column;
* poses are grouped into rows and read left to right, so an interaction sheet
  plays exactly the poses it contains;
* main sheets keep their 4x4 semantics (walk, beak/wing, weather, actions) and
  fall back to valley-aligned cells when a row cannot be read as four poses;
* every frame gets a foot anchor. Standing frames use their own feet, which
  removes the vertical jitter of the generated art; airborne or upside-down
  frames keep the row's ground line so their authored elevation survives.

Run from the project root after changing any sheet:

    python3 tool/generate_sprite_atlas.py

Requires Pillow, NumPy and SciPy.
"""

from __future__ import annotations

import pathlib
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "lib" / "sprite_atlas.g.dart"
STAGES = (
    "egg",
    "shell-chick",
    "chick",
    "pullet",
    "young-ostrich",
    "mature-ostrich",
    "bitcoin-ostrich",
)
INTERACTIONS = ("sniff", "wing-touch", "foot-touch")
ALPHA_THRESHOLD = 40
EIGHT_CONNECTED = np.ones((3, 3), dtype=bool)


class Box:
    def __init__(self, left: int, top: int, right: int, bottom: int, area: int):
        self.left, self.top, self.right, self.bottom = left, top, right, bottom
        self.area = area

    @property
    def width(self) -> int:
        return self.right - self.left

    @property
    def center_x(self) -> float:
        return (self.left + self.right) / 2

    @property
    def center_y(self) -> float:
        return (self.top + self.bottom) / 2

    def absorb(self, other: "Box") -> None:
        self.left = min(self.left, other.left)
        self.top = min(self.top, other.top)
        self.right = max(self.right, other.right)
        self.bottom = max(self.bottom, other.bottom)
        self.area += other.area

    def gap(self, other: "Box") -> float:
        dx = max(0, max(self.left, other.left) - min(self.right, other.right))
        dy = max(0, max(self.top, other.top) - min(self.bottom, other.bottom))
        return float(np.hypot(dx, dy))


def _poses(mask: np.ndarray) -> list[Box]:
    labels, count = ndimage.label(mask, structure=EIGHT_CONNECTED)
    slices = ndimage.find_objects(labels)
    areas = ndimage.sum_labels(mask, labels, index=np.arange(1, count + 1))
    boxes = [
        Box(s[1].start, s[0].start, s[1].stop, s[0].stop, int(area))
        for s, area in zip(slices, areas)
    ]
    boxes.sort(key=lambda box: -box.area)
    reference = np.median([box.area for box in boxes[: min(len(boxes), 12)]])
    major = [box for box in boxes if box.area >= reference * 0.18]
    for speck in (box for box in boxes if box.area < reference * 0.18):
        nearest = min(major, key=speck.gap)
        if speck.gap(nearest) < reference ** 0.5 * 0.6:
            nearest.absorb(speck)
    return major


def _split_wide(mask: np.ndarray, poses: list[Box]) -> list[Box]:
    width = float(np.median([pose.width for pose in poses]))
    result = []
    for pose in poses:
        parts = int(round(pose.width / width))
        if parts < 2 or pose.width < width * 1.6:
            result.append(pose)
            continue
        projection = mask[pose.top:pose.bottom, pose.left:pose.right].sum(axis=0)
        cuts = [0]
        for index in range(1, parts):
            center = index * pose.width / parts
            low = max(int(center - pose.width / parts * 0.35), cuts[-1] + 1)
            high = int(center + pose.width / parts * 0.35)
            cuts.append(low + int(np.argmin(projection[low:high])))
        cuts.append(pose.width)
        for start, end in zip(cuts, cuts[1:]):
            part = mask[pose.top:pose.bottom, pose.left + start:pose.left + end]
            ys, xs = np.nonzero(part)
            result.append(
                Box(
                    pose.left + start + int(xs.min()),
                    pose.top + int(ys.min()),
                    pose.left + start + int(xs.max()) + 1,
                    pose.top + int(ys.max()) + 1,
                    len(xs),
                )
            )
    return result


def _rows(poses: list[Box], count: int) -> list[list[Box]]:
    ordered = sorted(poses, key=lambda pose: pose.center_y)
    gaps = sorted(
        range(1, len(ordered)),
        key=lambda index: ordered[index].center_y - ordered[index - 1].center_y,
        reverse=True,
    )[: count - 1]
    rows, start = [], 0
    for index in sorted(gaps) + [len(ordered)]:
        rows.append(_absorb_fragments(ordered[start:index]))
        start = index
    return rows


def _absorb_fragments(row: list[Box]) -> list[Box]:
    """Detached wing tips or props join the closest pose of their row."""
    row = sorted(row, key=lambda pose: pose.center_x)
    typical = float(np.median([pose.area for pose in row]))
    while len(row) > 1:
        smallest = min(row, key=lambda pose: pose.area)
        if smallest.area >= typical * 0.4:
            break
        row.remove(smallest)
        min(row, key=lambda pose: abs(pose.center_x - smallest.center_x)).absorb(smallest)
    return row


def _grid_fallback(mask: np.ndarray, columns: int, rows: int) -> list[list[Box]]:
    """Valley-aligned cells, used when poses cannot be read individually."""

    def cuts(projection: np.ndarray, count: int) -> list[int]:
        nominal = len(projection) / count
        result = [0]
        for index in range(1, count):
            low = max(int((index - 0.4) * nominal), result[-1] + 1)
            high = int((index + 0.4) * nominal)
            result.append(low + int(np.argmin(projection[low:high])))
        return result + [len(projection)]

    grid = []
    row_cuts = cuts(mask.sum(axis=1), rows)
    for top, bottom in zip(row_cuts, row_cuts[1:]):
        band = mask[top:bottom]
        column_cuts = cuts(band.sum(axis=0), columns)
        cells = []
        for left, right in zip(column_cuts, column_cuts[1:]):
            ys, xs = np.nonzero(band[:, left:right])
            cells.append(
                Box(
                    left + int(xs.min()),
                    top + int(ys.min()),
                    left + int(xs.max()) + 1,
                    top + int(ys.max()) + 1,
                    len(xs),
                )
            )
        grid.append(cells)
    return grid


def _trim_foreign(mask: np.ndarray, grid: list[list[Box]]) -> None:
    """Shrinks rectangles that reach into another pose's body.

    A jumping pose's box can overlap the feet of the pose above it; drawn as a
    rectangle, those feet would float next to the pet. An edge is trimmed only
    when that costs the pose at most 3% of its own body.
    """
    labels, _ = ndimage.label(mask, structure=EIGHT_CONNECTED)
    boxes = [pose for row in grid for pose in row]
    bodies = [_body(labels, pose) for pose in boxes]
    for pose, body in zip(boxes, bodies):
        others = list(set(bodies) - {body})
        for _ in range(2):
            if not _trim_once(labels, pose, body, others):
                break


def _body(labels: np.ndarray, pose: Box) -> int:
    """Label of the largest component inside a pose's rectangle."""
    counts = np.bincount(labels[pose.top:pose.bottom, pose.left:pose.right].ravel())
    counts[0] = 0
    return int(np.argmax(counts))


def _trim_once(labels: np.ndarray, pose: Box, body: int, others: list[int]) -> bool:
    region = labels[pose.top:pose.bottom, pose.left:pose.right]
    foreign = np.isin(region, others)
    if not foreign.any():
        return False
    own = region == body
    ys, xs = np.nonzero(foreign)
    height, width = region.shape
    # (top, bottom, left, right) inside the region, one per trimmed edge.
    candidates = [
        (int(ys.max()) + 1, height, 0, width),
        (0, int(ys.min()), 0, width),
        (0, height, int(xs.max()) + 1, width),
        (0, height, 0, int(xs.min())),
    ]
    top, bottom, left, right = max(
        candidates, key=lambda c: own[c[0]:c[1], c[2]:c[3]].sum()
    )
    kept = own[top:bottom, left:right].sum()
    if bottom <= top or right <= left or own.sum() - kept > own.sum() * 0.03:
        return False
    pose.top, pose.bottom = pose.top + top, pose.top + bottom
    pose.left, pose.right = pose.left + left, pose.left + right
    return True


def _feet(mask: np.ndarray, box: Box) -> tuple[int, int]:
    """Lowest solid row and the x centroid of the bottom fifth of a pose."""
    sprite = mask[box.top:box.bottom, box.left:box.right]
    height, width = sprite.shape
    solid = np.nonzero(sprite.sum(axis=1) >= max(3, width * 0.04))[0]
    foot = int(solid[-1]) + 1 if len(solid) else height
    band = sprite[max(0, foot - max(2, height // 5)):foot]
    xs = np.nonzero(band)[1]
    center = float(xs.mean()) if len(xs) else width / 2
    return box.left + int(round(center)), box.top + foot


def analyse(path: pathlib.Path, columns: int, rows: int, fixed: bool) -> dict:
    mask = np.asarray(Image.open(path).convert("RGBA"))[..., 3] > ALPHA_THRESHOLD
    height, width = mask.shape
    poses = _split_wide(mask, _poses(mask))
    grid = _rows(poses, rows)
    if fixed and any(len(row) != columns for row in grid):
        grid = _grid_fallback(mask, columns, rows)
    _trim_foreign(mask, grid)
    frames = []
    for row in grid:
        anchors = [_feet(mask, pose) for pose in row]
        ground = float(np.median([foot_y for _, foot_y in anchors]))
        tolerance = float(np.median([pose.bottom - pose.top for pose in row])) * 0.12
        for pose, (foot_x, foot_y) in zip(row, anchors):
            if abs(foot_y - ground) > tolerance:
                # Airborne, upside-down or splashing: keep authored elevation.
                foot_x, foot_y = int(round(pose.center_x)), int(round(ground))
            frames.append(
                (pose.left, pose.top, pose.width, pose.bottom - pose.top, foot_x, foot_y)
            )
    reference = frames[0][5] - frames[0][1]
    return {
        "width": width,
        "height": height,
        "reference": reference,
        "frames": frames,
        "rows": [len(row) for row in grid],
    }


def sheets() -> list[tuple[str, int, int, bool]]:
    result = []
    for stage in STAGES:
        result.append((f"assets/32bit/sprites/sheets/zapagotchi-{stage}.png", 4, 4, True))
        for action in INTERACTIONS:
            result.append(
                (
                    "assets/32bit/sprites/interactions30/"
                    f"zapagotchi-{stage}-{action}.png",
                    10,
                    3,
                    False,
                )
            )
    return result


def main() -> int:
    lines = [
        "// GENERATED by tool/generate_sprite_atlas.py. Do not edit by hand.",
        "// Per-frame source rectangles and foot anchors measured from the art.",
        "",
        "part of 'pet_animation.dart';",
        "",
        "const Map<String, SpriteSheet> _spriteAtlas = {",
    ]
    for relative, columns, rows, fixed in sheets():
        data = analyse(ROOT / relative, columns, rows, fixed)
        print(f"{relative}: rows {data['rows']}")
        lines.append(f"  '{relative}': SpriteSheet(")
        lines.append(f"    width: {data['width']},")
        lines.append(f"    height: {data['height']},")
        lines.append(f"    referenceHeight: {data['reference']},")
        lines.append("    frames: [")
        for frame in data["frames"]:
            lines.append("      SpriteFrame({}, {}, {}, {}, {}, {}),".format(*frame))
        lines.append("    ],")
        lines.append("  ),")
    lines.append("};")
    OUTPUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    # Keep the output identical to what `dart format` would commit.
    dart = shutil.which("dart")
    if dart:
        subprocess.run([dart, "format", str(OUTPUT)], check=True, capture_output=True)
    else:
        print("dart not found: run `dart format lib/sprite_atlas.g.dart`")
    print(f"wrote {OUTPUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
