import math
import os
import struct
import zlib

# Pure-Python SDF renderer (zero deps) for razor-sharp anti-aliased GHOST icons.
BG = (11, 12, 14)       # #0B0C0E
FG = (242, 243, 245)    # #F2F3F5
FG_MID = (138, 141, 148)
ACCENT = (232, 168, 56) # #E8A838


def clamp01(v: float) -> float:
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def blend(dst, src, alpha: float):
    a = clamp01(alpha)
    inv = 1.0 - a
    return (
        dst[0] * inv + src[0] * a,
        dst[1] * inv + src[1] * a,
        dst[2] * inv + src[2] * a,
    )


def dist_segment(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    vx, vy = x2 - x1, y2 - y1
    wx, wy = px - x1, py - y1
    denom = vx * vx + vy * vy
    t = 0.0 if denom == 0 else clamp01((wx * vx + wy * vy) / denom)
    cx, cy = x1 + t * vx, y1 + t * vy
    return math.hypot(px - cx, py - cy)


def dist_arc(px: float, py: float, cx: float, cy: float, r: float, gap_half_deg: float) -> float:
    dx, dy = px - cx, py - cy
    ang = abs(math.degrees(math.atan2(dy, dx)))
    gap = math.radians(gap_half_deg)
    if ang <= gap_half_deg:
        # distance to nearest endpoint
        ex, ey = cx + r * math.cos(gap), cy + r * math.sin(gap)
        return min(math.hypot(px - ex, py - ey), math.hypot(px - ex, py + ey))
    return abs(math.hypot(dx, dy) - r)


def render_icon(size: int, scale_mark: float = 1.0, rounded_ratio: float = 0.0) -> bytes:
    raw = bytearray()
    aa = 1.15 / size * 64.0  # anti-alias feather in 64-unit design space
    cx, cy = 32.0, 32.0

    for y in range(size):
        raw.append(0)  # PNG filter type None
        py = (y + 0.5) / size * 64.0
        for x in range(size):
            px = (x + 0.5) / size * 64.0

            # Optional rounded rect mask (for favicon previews; iOS/PWA icons stay full-bleed opaque)
            col = BG

            # Subtle concentric hairline border inside non-maskable icons for crisp depth
            if rounded_ratio > 0:
                pass

            # Transform to mark space centered at (32, 32)
            mx = (px - cx) / scale_mark + cx
            my = (py - cy) / scale_mark + cy

            # Outer broken aperture ring (r=17, half-stroke=1.65, gap ±32° on right)
            d_outer = dist_arc(mx, my, cx, cy, 17.0, 32.5) - 1.6
            a_outer = clamp01(0.5 - d_outer / aa)
            if a_outer > 0:
                col = blend(col, FG, a_outer)

            # Inner broken aperture ring (r=9.6, half-stroke=1.2, gap ±45° on right)
            d_inner = dist_arc(mx, my, cx, cy, 9.6, 45.0) - 1.2
            a_inner = clamp01(0.5 - d_inner / aa)
            if a_inner > 0:
                col = blend(col, FG_MID, a_inner * 0.72)

            # Amber horizon tick
            d_tick = dist_segment(mx, my, 38.6, 32.0, 50.2, 32.0) - 1.35
            a_tick = clamp01(0.5 - d_tick / aa)
            if a_tick > 0:
                col = blend(col, ACCENT, a_tick)

            # Center locus dot
            d_dot = math.hypot(mx - cx, my - cy) - 3.6
            a_dot = clamp01(0.5 - d_dot / aa)
            if a_dot > 0:
                col = blend(col, ACCENT, a_dot)

            raw.extend((int(round(col[0])), int(round(col[1])), int(round(col[2]))))

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # 8-bit RGB
    idat = zlib.compress(bytes(raw), level=9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def main():
    out_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public")
    os.makedirs(out_dir, exist_ok=True)
    specs = [
        ("apple-touch-icon.png", 180, 0.96),
        ("pwa-192.png", 192, 0.98),
        ("pwa-512.png", 512, 0.98),
        ("pwa-maskable-512.png", 512, 0.72),
    ]
    for name, sz, sc in specs:
        data = render_icon(sz, scale_mark=sc)
        path = os.path.join(out_dir, name)
        with open(path, "wb") as f:
            f.write(data)
        print(f"Wrote {path} ({len(data)} bytes)")


if __name__ == "__main__":
    main()
