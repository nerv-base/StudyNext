"""Render StudyNext's Obsidian Titanium Halftone N and publish desktop icon assets.

Usage:
    python scripts/generate-icons.py            # redraw the artwork, refresh every asset
    python scripts/generate-icons.py --reuse    # only rebuild build/ and resources/icon.ico from resources/icon.png
    python scripts/generate-icons.py --cross-platform  # only write macOS/Linux assets, never Windows icons

Requires Pillow and NumPy. The 256-unit artwork matches the renderer's BrandMark.
Analytic signed distances are sampled on a 2048x2048 grid and reduced by
exact area filtering in premultiplied alpha to retain halo-free edges.
"""

from __future__ import annotations

import math
import struct
import sys
from io import BytesIO
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RESOURCES = ROOT / "resources"
BUILD = ROOT / "build"
ICON = RESOURCES / "icon.png"
TRAY = RESOURCES / "tray.png"
ICO_SIZES = (16, 24, 32, 48, 64, 128, 256)
LINUX_SIZES = (16, 32, 48, 64, 128, 256, 512)
ICNS_CHUNKS = (
    (b"icp4", 16),
    (b"icp5", 32),
    (b"icp6", 64),
    (b"ic07", 128),
    (b"ic08", 256),
    (b"ic09", 512),
    (b"ic10", 1024),
)
CROSS_SIZES = tuple(sorted({size for _, size in ICNS_CHUNKS} | set(LINUX_SIZES)))

CANVAS = 256
MASTER = 2048
SQUIRCLE_HALF = 120.0
SQUIRCLE_POWER = 4.4
TRAY_TEMPLATE_SCALE = 1.25
TRAY_SUPERSAMPLE = 8


def clamp(value, low=0.0, high=1.0):
    return max(low, min(high, value))


def rgb(hex_color):
    return tuple(int(hex_color[index:index + 2], 16) / 255 for index in (0, 2, 4))


def mix_rgb(first, second, t):
    t = clamp(t)
    return tuple(a + (b - a) * t for a, b in zip(first, second))


def coverage(distance):
    """Antialias one supersample at an SDF boundary."""
    return np.clip(0.5 - distance * (MASTER / CANVAS), 0, 1)


def soft_edge(distance, sigma):
    """Approximate a Gaussian-blurred edge from signed distance."""
    return 0.5 - 0.5 * np.tanh(0.8 * distance / sigma)


def paint(dst, color, alpha):
    """Composite a flat RGB layer over the opaque interior."""
    values = rgb(color) if isinstance(color, str) else color
    for channel, value in enumerate(values):
        plane = dst[..., channel]
        plane += (value - plane) * alpha


def gradient(dst, t, stops, mask=1):
    """Composite an SVG-style gradient with independent RGB and opacity stops."""
    offsets, colors, opacities = zip(*stops)
    alpha = np.interp(t, offsets, opacities).astype(np.float32) * mask
    for channel, values in enumerate(zip(*(rgb(color) for color in colors))):
        src = np.interp(t, offsets, values).astype(np.float32)
        plane = dst[..., channel]
        plane += (src - plane) * alpha


def squircle_distance(x, y):
    """Signed distance in canvas units to the 240x240 continuous squircle."""
    ux = np.abs(x - CANVAS / 2) / SQUIRCLE_HALF
    uy = np.abs(y - CANVAS / 2) / SQUIRCLE_HALF
    power = SQUIRCLE_POWER
    q = np.power(ux, power) + np.power(uy, power)
    s = np.power(q, 1.0 / power)
    del q
    factor = np.power(np.maximum(s, 1e-9), 1.0 - power)
    gux = np.sign(x - CANVAS / 2) * np.power(ux, power - 1.0) * factor
    guy = np.sign(y - CANVAS / 2) * np.power(uy, power - 1.0) * factor
    del ux, uy, factor
    grad = np.maximum(np.hypot(gux, guy), 1e-6)
    del gux, guy
    distance = (s - 1.0) * (SQUIRCLE_HALF / grad)
    del s, grad
    return distance


def dist_segment(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    length_sq = dx * dx + dy * dy
    if length_sq == 0:
        return math.hypot(px - ax, py - ay)
    t = clamp(((px - ax) * dx + (py - ay) * dy) / length_sq)
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def classify_blade(cx, cy):
    """Classify one halftone grid point into the prism, left, right, or bg field."""
    d_lp = dist_segment(cx, cy, 78.0, 76.0, 78.0, 182.0) - 17.5
    d_rp = dist_segment(cx, cy, 178.0, 74.0, 178.0, 180.0) - 17.5
    d_diag = dist_segment(cx, cy, 78.0, 76.0, 178.0, 180.0) - 17.8
    d_prism = dist_segment(cx, cy, 114.0, 114.0, 142.0, 143.0) - 13.5
    in_center_band = 108.0 <= cx <= 148.0 and 104.0 <= cy <= 152.0
    if d_prism <= 0 and in_center_band:
        return "prism", max(0.0, -d_prism / 13.5)
    if (d_lp <= 0 or (d_diag <= 0 and cx <= 136.0)) and not (d_rp <= 0):
        depth = clamp(-min(d_lp, d_diag if cx <= 136.0 else 999.0) / 17.5)
        return "left", depth
    if d_rp <= 0 or (d_diag <= 0 and cx >= 120.0):
        depth = clamp(-min(d_rp, d_diag if cx >= 120.0 else 999.0) / 17.5)
        return "right", depth
    return "bg", 0.0


def draw_dot(color, axis, cx, cy, radius, dot_rgb, opacity, halo=None):
    """Composite one antialiased dot using only its local bounding box."""
    extent = radius + 1.5
    if halo is not None:
        halo_offset, halo_sigma, _, _ = halo
        extent = radius + halo_offset + halo_sigma * 4.0
    scale = MASTER / CANVAS
    i0 = max(0, int(math.floor((cx - extent) * scale - 0.5)))
    i1 = min(MASTER, int(math.ceil((cx + extent) * scale - 0.5)) + 1)
    j0 = max(0, int(math.floor((cy - extent) * scale - 0.5)))
    j1 = min(MASTER, int(math.ceil((cy + extent) * scale - 0.5)) + 1)
    if i0 >= i1 or j0 >= j1:
        return
    xs = axis[i0:i1]
    ys = axis[j0:j1]
    d_dot = np.hypot(
        xs[None, :] - np.float32(cx),
        ys[:, None] - np.float32(cy),
    )
    region = color[j0:j1, i0:i1]
    if halo is not None:
        halo_offset, halo_sigma, halo_rgb, halo_opacity = halo
        paint(
            region,
            halo_rgb,
            halo_opacity * soft_edge(d_dot - (radius + halo_offset), halo_sigma),
        )
    paint(region, dot_rgb, opacity * coverage(d_dot - radius))


def render(*, small: bool = False) -> np.ndarray:
    """Render the canonical or small-size optical variant to premultiplied RGBA."""
    axis = (np.arange(MASTER, dtype=np.float32) + 0.5) * (CANVAS / MASTER)
    x, y = axis[None, :], axis[:, None]
    image = np.zeros((MASTER, MASTER, 4), dtype=np.float32)
    color = image[..., :3]
    base = squircle_distance(x, y)
    alpha = coverage(base)

    # Obsidian titanium base: vertical body gradient, top skylight, sapphire core glow.
    gradient(
        color,
        np.clip((y - 8.0) / 240.0, 0.0, 1.0),
        [(0.0, "272A32", 1.0), (0.46, "14161C", 1.0), (1.0, "090A0E", 1.0)],
    )
    gradient(
        color,
        np.clip(np.hypot(x - 128.0, y - 18.0) / 192.0, 0.0, 1.0),
        [(0.0, "FFFFFF", 0.17), (0.55, "94A3B8", 0.04), (1.0, "000000", 0.0)],
    )
    gradient(
        color,
        np.clip(np.hypot(x - 128.0, y - 128.0) / 76.0, 0.0, 1.0),
        [(0.0, "38BDF8", 0.18), (1.0, "090A0E", 0.0)],
    )

    if small:
        margin, count, pad = 34.0, 11, 22.0
    else:
        margin, count, pad = 26.0, 19, 18.0
    step = (CANVAS - 2.0 * margin) / (count - 1)
    half_extent = CANVAS / 2 - pad

    for row in range(count):
        cy = margin + row * step
        for col in range(count):
            cx = margin + col * step
            ux = abs(cx - CANVAS / 2) / half_extent
            uy = abs(cy - CANVAS / 2) / half_extent
            if ux ** SQUIRCLE_POWER + uy ** SQUIRCLE_POWER > 1.0:
                continue
            kind, depth = classify_blade(cx, cy)
            ty = clamp((cy - 50.0) / 156.0)
            if kind == "prism":
                radius = (6.3 + depth * 0.6) if small else (3.5 + depth * 1.4)
                dot_rgb = mix_rgb(rgb("E0F2FE"), rgb("38BDF8"), clamp((cx - 106.0) / 44.0))
                halo = (
                    2.2 if small else 1.8,
                    1.6,
                    rgb("38BDF8"),
                    0.34 if small else 0.28,
                )
                opacity = 1.0
            elif kind == "left":
                if small:
                    radius = 6.1 + depth * 0.9
                    dot_rgb = mix_rgb(rgb("FFFFFF"), rgb("E2EBF8"), ty)
                else:
                    radius = 3.25 + depth * 1.45 + (1.0 - ty) * 0.45
                    dot_rgb = mix_rgb(rgb("FFFFFF"), rgb("D4DFEE"), ty)
                halo = None
                opacity = 1.0
            elif kind == "right":
                if small:
                    radius = 5.8 + depth * 0.8
                    dot_rgb = mix_rgb(rgb("E2EBF8"), rgb("9CB1CE"), ty)
                else:
                    radius = 2.95 + depth * 1.35 + (1.0 - ty) * 0.35
                    dot_rgb = mix_rgb(rgb("DCE6F5"), rgb("869BB8"), ty)
                halo = None
                opacity = 1.0
            else:
                if small:
                    radius = 2.6
                    opacity = 0.06
                else:
                    rad = math.hypot(cx - CANVAS / 2, cy - CANVAS / 2) / 115.0
                    radius = max(0.9, 1.85 - rad * 0.8)
                    opacity = 0.09
                dot_rgb = rgb("CBD5E1")
                halo = None
            draw_dot(color, axis, cx, cy, radius, dot_rgb, opacity, halo)

    # Top-lit metallic bevel: 2.5u stroke centered 1.5u inside the outer contour.
    bevel_mask = coverage(np.abs(base + 1.5) - 1.25)
    bevel_opacity = np.interp(
        np.clip((y - 8.0) / 240.0, 0.0, 1.0),
        (0.0, 0.35, 1.0),
        (0.52, 0.16, 0.06),
    ).astype(np.float32)
    paint(color, "FFFFFF", bevel_mask * bevel_opacity)

    color *= alpha[..., None]
    image[..., 3] = alpha
    return image


def box_axis(source: np.ndarray, size: int) -> np.ndarray:
    """Reduce the leading axis with exact overlap weights, even for 24 and 48 px."""
    length = len(source)
    result = np.empty((size, *source.shape[1:]), dtype=source.dtype)
    # Measure all boundaries in integer units (one input sample spans `size`).
    for i in range(size):
        start, end = i * length, (i + 1) * length
        indices = np.arange(start // size, (end + size - 1) // size)
        weights = (np.minimum((indices + 1) * size, end) - np.maximum(indices * size, start)) / length
        shape = (len(weights),) + (1,) * (source.ndim - 1)
        result[i] = np.sum(source[indices] * weights.reshape(shape), axis=0)
    return result


def downsample_box(source: np.ndarray, size: int) -> np.ndarray:
    length = len(source)
    if length % size == 0:
        step = length // size
        return source.reshape(size, step, size, step, 4).mean(axis=(1, 3), dtype=np.float64)
    return box_axis(box_axis(source, size).swapaxes(0, 1), size).swapaxes(0, 1)


def to_premultiplied(image: Image.Image) -> np.ndarray:
    rgba = np.asarray(image.convert("RGBA"), dtype=np.float64) / 255.0
    rgba[..., :3] *= rgba[..., 3:]
    return rgba


def to_image(premultiplied: np.ndarray, size: int) -> Image.Image:
    reduced = downsample_box(premultiplied, size)
    alpha = reduced[..., 3:]
    rgb_planes = reduced[..., :3]
    rgb_planes /= np.maximum(alpha, 1e-6)
    pixels = np.round(np.clip(reduced, 0, 1) * 255).astype(np.uint8)
    pixels[..., :3][pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels)


def png_bytes(image: Image.Image) -> bytes:
    buffer = BytesIO()
    image.save(buffer, "PNG", optimize=True)
    return buffer.getvalue()


def dib_frame(png: bytes, size: int) -> bytes:
    """Encode a small ICO frame as a bottom-up 32-bit BGRA DIB with an AND mask."""
    with Image.open(BytesIO(png)) as image:
        if image.size != (size, size):
            raise ValueError(f"Expected a {size}x{size} frame, got {image.size}")
        rgba = np.array(image.convert("RGBA"), dtype=np.uint8)
    bgra = rgba[::-1, :, [2, 1, 0, 3]].tobytes()
    mask_stride = ((size + 31) // 32) * 4
    mask = bytearray(mask_stride * size)
    for y in range(size):
        row = rgba[size - 1 - y]
        mask_row = y * mask_stride
        for x in range(size):
            if row[x, 3] == 0:
                mask[mask_row + x // 8] |= 1 << (7 - (x % 8))
    mask_bytes = bytes(mask)
    header = struct.pack(
        "<IiiHHIIiiII",
        40,
        size,
        size * 2,
        1,
        32,
        0,
        len(bgra) + len(mask_bytes),
        0,
        0,
        0,
        0,
    )
    return header + bgra + mask_bytes


def encode_ico(frames: dict[int, bytes]) -> bytes:
    """Pack DIB frames for 16-128 px and keep only the 256 px frame PNG-compressed."""
    payloads = {
        size: frames[size] if size == 256 else dib_frame(frames[size], size)
        for size in ICO_SIZES
    }
    directory = bytearray(struct.pack("<HHH", 0, 1, len(ICO_SIZES)))
    offset = len(directory) + 16 * len(ICO_SIZES)
    for size in ICO_SIZES:
        payload = payloads[size]
        directory.extend(
            struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(payload), offset)
        )
        offset += len(payload)
    return bytes(directory) + b"".join(payloads[size] for size in ICO_SIZES)


def encode_icns(frames: dict[int, bytes]) -> bytes:
    """Pack PNG-backed frames into a standard big-endian ICNS container."""
    chunks = []
    for chunk_type, size in ICNS_CHUNKS:
        payload = frames[size]
        chunks.append(chunk_type + struct.pack(">I", len(payload) + 8) + payload)
    body = b"".join(chunks)
    return b"icns" + struct.pack(">I", len(body) + 8) + body


def segment_distance(x, y, ax, ay, bx, by):
    """Vectorized unsigned distance from a grid to a line segment."""
    dx, dy = bx - ax, by - ay
    length_sq = dx * dx + dy * dy
    if length_sq == 0:
        return np.hypot(x - ax, y - ay)
    t = np.clip(((x - ax) * dx + (y - ay) * dy) / length_sq, 0.0, 1.0)
    return np.hypot(x - ax - t * dx, y - ay - t * dy)


def tray_template_distance(x, y):
    """Signed distance to the monochrome StudyNext N-prism mark in canvas units."""
    cx = (x - CANVAS / 2) / TRAY_TEMPLATE_SCALE + CANVAS / 2
    cy = (y - CANVAS / 2) / TRAY_TEMPLATE_SCALE + CANVAS / 2
    left = segment_distance(cx, cy, 78.0, 76.0, 78.0, 182.0) - 17.5
    right = segment_distance(cx, cy, 178.0, 74.0, 178.0, 180.0) - 17.5
    diagonal = segment_distance(cx, cy, 78.0, 76.0, 178.0, 180.0) - 17.8
    prism = (np.abs(cx - CANVAS / 2) + np.abs(cy - CANVAS / 2) - 30.0) / math.sqrt(2.0)
    return np.minimum(np.minimum(left, right), np.minimum(diagonal, prism))


def render_tray_template(size: int) -> bytes:
    """Render a pure-black macOS template icon with antialiased alpha."""
    resolution = size * TRAY_SUPERSAMPLE
    axis = (np.arange(resolution, dtype=np.float32) + 0.5) * (CANVAS / resolution)
    distance = tray_template_distance(axis[None, :], axis[:, None])
    coverage_hi = np.clip(0.5 - distance * (resolution / CANVAS), 0.0, 1.0)
    alpha = coverage_hi.reshape(size, TRAY_SUPERSAMPLE, size, TRAY_SUPERSAMPLE).mean(axis=(1, 3))
    rgba = np.zeros((size, size, 4), dtype=np.uint8)
    rgba[..., 3] = np.round(alpha * 255.0).astype(np.uint8)
    return png_bytes(Image.fromarray(rgba))


def publish_cross_platform(frames: dict[int, bytes]) -> None:
    """Write the macOS ICNS, Linux PNG icon set, and monochrome tray templates."""
    BUILD.mkdir(parents=True, exist_ok=True)
    icons_dir = BUILD / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)
    RESOURCES.mkdir(parents=True, exist_ok=True)
    for size in LINUX_SIZES:
        (icons_dir / f"{size}x{size}.png").write_bytes(frames[size])
    (BUILD / "icon.icns").write_bytes(encode_icns(frames))
    (RESOURCES / "trayTemplate.png").write_bytes(render_tray_template(22))
    (RESOURCES / "trayTemplate@2x.png").write_bytes(render_tray_template(44))


def publish_icons(frames: dict[int, bytes]) -> None:
    """Write identical Windows ICO files and copy the canonical PNG into build/."""
    ico = encode_ico(frames)
    BUILD.mkdir(parents=True, exist_ok=True)
    RESOURCES.mkdir(parents=True, exist_ok=True)
    (BUILD / "icon.ico").write_bytes(ico)
    (RESOURCES / "icon.ico").write_bytes(ico)
    (BUILD / "icon.png").write_bytes(frames[256])


def main() -> None:
    args = sys.argv[1:]
    cross_only = "--cross-platform" in args
    reuse = "--reuse" in args
    sizes = CROSS_SIZES if cross_only else tuple(sorted(set(ICO_SIZES) | set(CROSS_SIZES)))

    if reuse:
        canonical = ICON.read_bytes()
        with Image.open(BytesIO(canonical)) as icon:
            if icon.format != "PNG" or icon.size != (256, 256) or canonical[24:26] != b"\x08\x06":
                raise SystemExit(f"{ICON} must be a 256x256 8-bit RGBA PNG")
            source = to_premultiplied(icon)
            source_icon = icon.convert("RGBA")
        frames = {}
        for size in sizes:
            if size == 256:
                frames[size] = canonical
            elif size < 256:
                frames[size] = png_bytes(to_image(source, size))
            else:
                frames[size] = png_bytes(
                    source_icon.resize((size, size), Image.Resampling.LANCZOS)
                )
        publish_cross_platform(frames)
        if cross_only:
            print("Rebuilt cross-platform icons from resources/icon.png")
            return
        publish_icons(frames)
        print(
            "Rebuilt build/icon.png, build/icon.ico, resources/icon.ico and cross-platform icons "
            "from resources/icon.png"
        )
        return

    frames = {}
    for small in (False, True):
        master = render(small=small)
        for size in sizes:
            if (size <= 32) == small:
                frames[size] = png_bytes(to_image(master, size))
        del master

    publish_cross_platform(frames)
    if cross_only:
        print("Wrote build/icon.icns, build/icons/*.png and resources/trayTemplate*.png")
        return

    ICON.write_bytes(frames[256])
    TRAY.write_bytes(frames[32])
    publish_icons(frames)
    print(
        "Wrote resources/icon.png, resources/tray.png, resources/icon.ico, "
        "build/icon.png, build/icon.ico, build/icon.icns, build/icons/*.png and "
        "resources/trayTemplate*.png"
    )


if __name__ == "__main__":
    main()
