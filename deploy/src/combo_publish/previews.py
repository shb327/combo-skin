"""Link-preview JPEGs (spec 022, R2): one per finish with combos, made from its best-rated
combo's watermarked 1920 version at 1280 x 720, under `og/<combo id>/<version id>.jpg`. The key
depends on the data alone, so a new screenshot always gets a new URL.

Only `publish` makes and uploads them, and records each finish's preview in the data manifest;
the prerender names exactly the previews the manifest records, so a merge deploy, which never
touches the images, only names previews its data's publish uploaded (spec 026, Design).
"""

import hashlib
import io
import json
import re
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from PIL import Image, UnidentifiedImageError

from combo_publish.bucket import Bucket
from combo_publish.export import COUNTS_FILE
from combo_publish.http import Http
from combo_publish.images import IMMUTABLE, ImageError, Uploaded, read_local
from combo_publish.settings import Settings

PREFIX = "og/"
KEY = re.compile(r"^og/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)\.jpg$")
SOURCE = re.compile(r"^combos/([A-Za-z0-9_-]+)/([A-Za-z0-9_-]+)/1920\.webp$")
SIZE = (1280, 720)
QUALITY = 85
MAKES_AT_ONCE = 4

type Json = Any


def source_key(key: str) -> str:
    """The screenshot version a preview is made from."""
    found = KEY.fullmatch(key)
    if found is None:
        raise ImageError(f"Not a preview key: {key}")
    return f"combos/{found[1]}/{found[2]}/1920.webp"


def _preview_of(combo: Json, image_base: str) -> str | None:
    screenshot = combo.get("screenshot") or {}
    for image in screenshot.get("images", []):
        url = str(image.get("url", ""))
        found = SOURCE.fullmatch(url.removeprefix(image_base + "/"))
        if url.startswith(image_base + "/") and found is not None:
            return f"{PREFIX}{found[1]}/{found[2]}.jpg"
    return None


def preview_keys(files: dict[str, bytes], image_base: str) -> dict[str, str]:
    """Each finish's preview: its best-rated combo with a 1920 version on the image host (the
    first listed of equal ratings, as the site shows them). A finish without one has none."""
    found: dict[str, str] = {}
    for path, body in sorted(files.items()):
        if path == COUNTS_FILE:
            continue
        combos = json.loads(body)
        ranked = sorted(
            ((combo, _preview_of(combo, image_base)) for combo in combos),
            key=lambda pair: -float(pair[0]["rating"]),
        )
        key = next((key for _, key in ranked if key is not None), None)
        if key is not None:
            found[path] = key
    return found


def make_jpeg(source: bytes) -> bytes:
    """A 1280 x 720 JPEG of a screenshot version (16:9, so nothing is cut)."""
    try:
        with Image.open(io.BytesIO(source)) as picture:
            picture.load()
            fitted = picture.convert("RGB")
    except (UnidentifiedImageError, OSError) as error:
        raise ImageError(f"The screenshot is not an image: {error}") from error
    if fitted.size != SIZE:
        fitted = fitted.resize(SIZE, Image.Resampling.LANCZOS)
    out = io.BytesIO()
    fitted.save(out, "JPEG", quality=QUALITY, optimize=True)
    return out.getvalue()


def upload(http: Http, settings: Settings, bucket: Bucket, keys: Iterable[str]) -> Uploaded:
    """Makes each preview from the local public bucket's 1920 version and uploads it, checking
    the returned ETag against the MD5 of the bytes sent."""

    def one(key: str) -> int:
        source = source_key(key)
        found = read_local(http, settings, source)
        if found is None:
            raise ImageError(f"The local bucket has no {source}")
        try:
            body = make_jpeg(found[0])
        except ImageError as error:
            raise ImageError(f"{source}: {error}") from error
        etag = bucket.put(key, body, "image/jpeg", IMMUTABLE)
        if etag != hashlib.md5(body, usedforsecurity=False).hexdigest():
            raise ImageError(f"{key} was stored with an ETag that does not match its bytes")
        return len(body)

    result = Uploaded()
    with ThreadPoolExecutor(max_workers=MAKES_AT_ONCE) as pool:
        for size in pool.map(one, sorted(keys)):
            result.count += 1
            result.size += size
    return result
