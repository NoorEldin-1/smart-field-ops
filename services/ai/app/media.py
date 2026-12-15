"""Turns report attachments into what a model can read: pictures and PDFs as they are,
videos as a few still frames plus their sound (transcribed by the caller)."""

import asyncio
import logging
import os
import tempfile
from dataclasses import dataclass

log = logging.getLogger("ai.media")

IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp", "image/gif")
PDF_TYPE = "application/pdf"
MAX_IMAGES = 6  # photos plus video frames sent to the model, to keep each call cheap
VIDEO_FRAMES = 3


@dataclass
class Media:
    data: bytes
    type: str  # an IMAGE_TYPES entry or PDF_TYPE
    name: str


async def _run(*args: str) -> bool:
    try:
        p = await asyncio.create_subprocess_exec(
            *args, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL
        )
        await asyncio.wait_for(p.wait(), timeout=60)
        return p.returncode == 0
    except (OSError, TimeoutError) as e:
        log.warning("ffmpeg failed: %s", e)
        return False


async def video_parts(data: bytes, name: str) -> tuple[list[Media], bytes | None]:
    """A few evenly spaced frames and the sound track (mp3) of a video. Empty when ffmpeg can't read it."""
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "in")
        with open(src, "wb") as f:
            f.write(data)
        frames: list[Media] = []
        if await _run(
            "ffmpeg",
            "-loglevel",
            "error",
            "-i",
            src,
            "-vf",
            "fps=1/2,scale=768:-2",
            "-frames:v",
            str(VIDEO_FRAMES),
            os.path.join(d, "f%d.jpg"),
        ):
            for i in range(1, VIDEO_FRAMES + 1):
                p = os.path.join(d, f"f{i}.jpg")
                if os.path.exists(p):
                    with open(p, "rb") as f:
                        frames.append(Media(f.read(), "image/jpeg", f"{name} frame {i}"))
        audio = None
        a = os.path.join(d, "a.mp3")
        if await _run(
            "ffmpeg", "-loglevel", "error", "-i", src, "-vn", "-ac", "1", "-b:a", "48k", "-t", "120", a
        ) and os.path.exists(a):
            with open(a, "rb") as f:
                audio = f.read() or None
        return frames, audio


def limit_images(media: list[Media]) -> list[Media]:
    out, images = [], 0
    for m in media:
        if m.type in IMAGE_TYPES:
            if images >= MAX_IMAGES:
                continue
            images += 1
        out.append(m)
    return out
