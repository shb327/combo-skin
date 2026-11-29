"""Spec 022: the link-preview JPEGs the publish makes and uploads (criterion 3), the prerender
both the publish and the merge deploy run, and how a merge deploy names only the previews the
live data's publish uploaded."""

import io
import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest
from PIL import Image

from combo_publish import images, manifest, previews
from combo_publish.bucket import ObjectInfo
from combo_publish.settings import Origins
from combo_publish.state import State
from tests.support import World, combo, key_of, screenshot_keys, webp

LIVE = "https://combo-test.pages.dev"
IMMUTABLE = "public, max-age=31536000, immutable"
ORIGINS = Origins("https://combo.skin", "https://img.combo.skin", "https://view.combo.skin")


@pytest.fixture
def ready(world: World) -> World:
    world.add(
        combo("a", ("specialist", "mogul"), ("karambit", "fade"), rating=9.5),
        combo("b", ("sport", "vice"), ("karambit", "fade"), rating=7.0),
    )
    return world


def colour(picture: Image.Image, at: tuple[int, int]) -> tuple[int, int, int]:
    red, green, blue = picture.convert("RGB").getpixel(at)  # type: ignore[misc]
    return red, green, blue


def deployed_manifest(world: World, deployment: str) -> Any:
    path = world.root / "deployments" / deployment / "data" / "manifest.json"
    return json.loads(path.read_text())


def prerenders(world: World) -> list[Any]:
    return [call for call in world.calls("npm") if call["argv"][:2] == ["run", "prerender"]]


def build(world: World) -> tuple[int, str, str, Path]:
    out = world.root / "out"
    result = world.run("deploy-code", "build", "--out", str(out))
    return result.code, result.out, result.err, out


# The publish


def test_the_publish_uploads_a_preview_of_each_finish_s_best_combo(ready: World) -> None:
    result = ready.run("publish")
    assert result.code == 0, result.err
    assert deployed_manifest(ready, "dep2")["previews"] == {
        "data/gloves/specialist/mogul.json": "og/a/v1.jpg",
        "data/gloves/sport/vice.json": "og/b/v1.jpg",
        # Both combos are on Karambit | Fade: the best rated gives its preview.
        "data/knives/karambit/fade.json": "og/a/v1.jpg",
    }
    for key, source in (
        ("og/a/v1.jpg", "combos/a/v1/1920.webp"),
        ("og/b/v1.jpg", "combos/b/v1/1920.webp"),
    ):
        body, kind, cache = ready.public.store[key]
        assert (kind, cache) == ("image/jpeg", IMMUTABLE)
        picture = Image.open(io.BytesIO(body))
        assert (picture.format, picture.size) == ("JPEG", (1280, 720))
        # Made from the screenshot's 1920 version: its colour, not another's.
        expected = colour(Image.open(io.BytesIO(ready.local_images[source])), (5, 5))
        got = colour(picture, (640, 360))
        assert all(abs(a - b) <= 8 for a, b in zip(got, expected, strict=True)), (got, expected)
    assert "Previews: 2 link-preview images, 2 made and uploaded" in result.out
    # The publish records them as used, so pruning keeps them while they are live.
    assert {"og/a/v1.jpg", "og/b/v1.jpg"} <= set(ready.state()["live"]["images"])


def test_a_preview_already_uploaded_is_not_made_again(ready: World) -> None:
    assert ready.run("publish").code == 0
    ready.public.puts.clear()
    again = ready.run("publish")
    assert again.code == 0, again.err
    assert not [key for key in ready.public.puts if key.startswith("og/")]
    assert "Previews: 2 link-preview images, 0 made and uploaded (0.0 MB), 2 already there" in (
        again.out
    )


def test_a_new_screenshot_version_gets_a_new_preview_url(ready: World) -> None:
    assert ready.run("publish").code == 0
    ready.api.combos[0] = combo(
        "a", ("specialist", "mogul"), ("karambit", "fade"), rating=9.5, version="v2"
    )
    for key in screenshot_keys("a", "v2"):
        ready.local_images[key] = webp(key)
    result = ready.run("publish")
    assert result.code == 0, result.err
    previews_now = deployed_manifest(ready, "dep4")["previews"]
    assert previews_now["data/gloves/specialist/mogul.json"] == "og/a/v2.jpg"
    assert previews_now["data/knives/karambit/fade.json"] == "og/a/v2.jpg"
    assert "og/a/v2.jpg" in ready.public.puts
    # The old one stays until pruning finds it unused for 30 days.
    assert "og/a/v1.jpg" in ready.public.store


def test_the_best_rated_combo_with_a_screenshot_gives_the_preview(world: World) -> None:
    world.add(
        combo("top", ("specialist", "mogul"), ("karambit", "fade"), rating=9.9, screenshot=False),
        combo("next", ("specialist", "mogul"), ("bayonet", "lore"), rating=8.0),
        combo(
            "none", ("sport", "vice"), ("karambit", "doppler-ruby"), rating=7.0, screenshot=False
        ),
    )
    result = world.run("publish")
    assert result.code == 0, result.err
    assert deployed_manifest(world, "dep2")["previews"] == {
        "data/gloves/specialist/mogul.json": "og/next/v1.jpg",
        "data/knives/bayonet/lore.json": "og/next/v1.jpg",
    }


def test_a_dry_run_makes_and_uploads_no_preview(ready: World) -> None:
    result = ready.run("publish", "--dry-run")
    assert result.code == 0, result.err
    assert "Previews: 2 link-preview images, 2 to make and upload" in result.out
    assert ready.public.puts == []


def test_a_screenshot_missing_locally_stops_the_publish_before_deploying(ready: World) -> None:
    del ready.local_images["combos/b/v1/1920.webp"]
    result = ready.run("publish")
    assert result.code == 1
    assert "combos/b/v1/1920.webp" in result.err
    assert ready.deploys() == []


def test_previews_are_pruned_like_the_other_images() -> None:
    state = State()
    state.images = {"og/old/v1.jpg": "2026-10-01", "og/new/v1.jpg": "2026-11-20"}
    listing = {key: ObjectInfo(1, "e") for key in state.images}
    assert images.due(state, listing, date(2026, 11, 22)) == ["og/old/v1.jpg"]


def test_a_preview_jpeg_is_1280_by_720_whatever_the_source() -> None:
    out = io.BytesIO()
    Image.new("RGB", (1920, 1080), (10, 200, 30)).save(out, "WEBP")
    picture = Image.open(io.BytesIO(previews.make_jpeg(out.getvalue())))
    assert (picture.format, picture.size, picture.mode) == ("JPEG", (1280, 720), "RGB")
    with pytest.raises(images.ImageError, match="not an image"):
        previews.make_jpeg(b"not an image")


# The prerender, in the shared assembly


def test_the_publish_prerenders_the_site_folder_it_deploys(ready: World) -> None:
    result = ready.run("publish")
    assert result.code == 0, result.err
    [call] = prerenders(ready)[:1]
    assert call["argv"][:3] == ["run", "prerender", "--"]
    assert call["argv"][4] == "--missing-copies"
    assert call["missing"] == []
    assert Path(call["cwd"]).name == "website"
    assert call["env"]["VITE_IMAGE_BASE_URL"] == "https://img.combo.skin"
    assert not {"CLOUDFLARE_API_TOKEN", "AWS_ACCESS_KEY_ID"} & set(call["env"])
    builds = [i for i, one in enumerate(ready.calls("npm")) if one["argv"] == ["run", "build"]]
    rendered = [
        i for i, one in enumerate(ready.calls("npm")) if one["argv"][:2] == ["run", "prerender"]
    ]
    assert builds[0] < rendered[0]
    page = ready.root / "deployments" / "dep2" / "gloves" / "specialist" / "mogul" / "combos.html"
    assert "https://img.combo.skin/og/a/v1.jpg" in page.read_text()
    assert (ready.root / "deployments" / "dep2" / "404.html").is_file()


def test_a_catalog_copy_neither_uploaded_nor_local_reaches_the_prerender(ready: World) -> None:
    missing = key_of("gloves/specialist/crimson-kimono")
    del ready.local_images[missing]
    result = ready.run("publish")
    assert result.code == 0, result.err
    assert prerenders(ready)[0]["missing"] == [missing]


def test_a_failing_prerender_stops_the_publish_before_any_upload(ready: World) -> None:
    (ready.root / "prerender-fails").write_text("")
    result = ready.run("publish")
    assert result.code == 1
    assert "npm run prerender failed" in result.err
    assert ready.public.puts == []
    assert ready.deploys() == []


@pytest.mark.parametrize("dry_run", [False, True])
def test_a_page_naming_a_preview_the_publish_does_not_upload_stops_it(
    ready: World, dry_run: bool
) -> None:
    (ready.root / "prerender-names").write_text("og/zz/v9.jpg")
    result = ready.run("publish", *(["--dry-run"] if dry_run else []))
    assert result.code == 1
    assert (
        "The pages name 1 image that this publish neither uploads nor finds in the bucket: "
        "https://img.combo.skin/og/zz/v9.jpg"
    ) in result.err
    assert ready.public.puts == []
    assert ready.deploys() == []


def test_a_page_naming_a_catalog_copy_that_is_nowhere_stops_the_publish(ready: World) -> None:
    missing = key_of("gloves/specialist/crimson-kimono")
    del ready.local_images[missing]
    (ready.root / "prerender-names").write_text(missing)
    result = ready.run("publish")
    assert result.code == 1
    assert f"https://img.combo.skin/{missing}" in result.err
    assert ready.public.puts == []
    assert ready.deploys() == []


def test_a_page_naming_a_catalog_copy_the_publish_uploads_is_fine(ready: World) -> None:
    (ready.root / "prerender-names").write_text(key_of("gloves/specialist/crimson-kimono"))
    result = ready.run("publish")
    assert result.code == 0, result.err


# Merge deploys: the previews of the live data's publish, or none


def test_a_merge_deploy_names_the_previews_the_live_publish_uploaded(ready: World) -> None:
    assert ready.run("publish").code == 0
    code, out, err, folder = build(ready)
    assert code == 0, err
    built = json.loads((folder / "site" / "data" / "manifest.json").read_text())
    assert built["previews"] == deployed_manifest(ready, "dep2")["previews"]
    call = prerenders(ready)[-1]
    assert call["missing"] == []
    assert "2 preview images checked on the image host" in out
    heads = [url for method, url in ready.http.sent if method == "HEAD"]
    assert "https://img.combo.skin/og/a/v1.jpg" in heads


def test_a_merge_deploy_on_data_published_before_previews_uses_the_site_image(ready: World) -> None:
    """The live data of the first merge after spec 022 has a manifest with no previews, and no
    preview is in the bucket: the pages name none, and the build goes on."""
    assert ready.run("publish").code == 0
    old = deployed_manifest(ready, "dep2")
    del old["previews"]
    for deployment in ("dep1", "dep2"):
        path = ready.root / "deployments" / deployment / "data" / "manifest.json"
        path.write_text(json.dumps(old, indent=2) + "\n")
    for key in [key for key in ready.public.store if key.startswith("og/")]:
        del ready.public.store[key]
    code, out, err, folder = build(ready)
    assert code == 0, err
    built = json.loads((folder / "site" / "data" / "manifest.json").read_text())
    assert built.get("previews", {}) == {}
    assert "0 preview images checked on the image host" in out
    assert not [url for method, url in ready.http.sent if method == "HEAD" and "/og/" in url]
    assert not list((folder / "site").rglob("combos.html"))


def test_a_merge_deploy_tells_the_prerender_which_catalog_copies_are_missing(ready: World) -> None:
    assert ready.run("publish").code == 0
    missing = key_of("gloves/specialist/crimson-kimono")
    del ready.public.store[missing]
    code, _, err, _ = build(ready)
    assert code == 0, err
    assert prerenders(ready)[-1]["missing"] == [missing]


def test_a_merge_deploy_stops_if_a_recorded_preview_is_gone(ready: World) -> None:
    assert ready.run("publish").code == 0
    del ready.public.store["og/b/v1.jpg"]
    code, _, err, _ = build(ready)
    assert code == 1
    assert err.strip() == (
        "Needs a publish from the Mac: 1 preview images of this code are not uploaded."
    )


def test_a_merge_deploy_stops_if_a_page_names_a_catalog_copy_that_is_not_uploaded(
    ready: World,
) -> None:
    assert ready.run("publish").code == 0
    missing = key_of("gloves/specialist/crimson-kimono")
    del ready.public.store[missing]
    (ready.root / "prerender-names").write_text(missing)
    code, _, err, folder = build(ready)
    assert code == 1
    assert f"https://img.combo.skin/{missing}" in err
    assert not folder.exists()


# The manifest's previews


def manifest_with(previews_map: dict[str, str]) -> bytes:
    counts = b'{"gloves": {}, "knives": {}}'
    files = {"data/combo-counts.json": counts, "data/gloves/sport/vice.json": b"[]"}
    raw = json.loads(
        manifest.make(
            files,
            data_version="a" * 64,
            exported_at="2026-11-22T03:00:00",
            exported_with="b" * 40,
            origins=ORIGINS,
        ).encode()
    )
    raw["previews"] = previews_map
    return json.dumps(raw).encode()


def test_a_manifest_without_previews_reads_as_none() -> None:
    raw = json.loads(manifest_with({}))
    del raw["previews"]
    assert manifest.parse(json.dumps(raw).encode()).previews == {}


def test_a_manifest_keeps_its_previews_through_a_merge_deploy() -> None:
    parsed = manifest.parse(manifest_with({"data/gloves/sport/vice.json": "og/a/v1.jpg"}))
    assert parsed.previews == {"data/gloves/sport/vice.json": "og/a/v1.jpg"}
    kept = parsed.with_files(
        {"data/combo-counts.json": b"{}", "data/gloves/sport/vice.json": b"[]"}
    )
    assert kept.previews == parsed.previews
    dropped = parsed.with_files({"data/combo-counts.json": b"{}"})
    assert dropped.previews == {}
    assert json.loads(kept.encode())["previews"] == {"data/gloves/sport/vice.json": "og/a/v1.jpg"}


@pytest.mark.parametrize(
    ("previews_map", "said"),
    [
        ({"data/gloves/sport/vice.json": "combos/a/v1/1920.webp"}, "not a preview key"),
        ({"data/gloves/sport/vice.json": "og/../v1.jpg"}, "not a preview key"),
        ({"data/knives/karambit/fade.json": "og/a/v1.jpg"}, "not a listed data file"),
    ],
)
def test_a_bad_preview_in_a_manifest_is_refused(previews_map: dict[str, str], said: str) -> None:
    with pytest.raises(manifest.ManifestError, match=said):
        manifest.parse(manifest_with(previews_map))


def test_preview_keys_come_from_the_data_alone() -> None:
    a = combo("a", ("specialist", "mogul"), ("karambit", "fade"), rating=9.5)
    b = combo("b", ("specialist", "mogul"), ("bayonet", "lore"), rating=9.5, version="v7")
    for one in (a, b):
        for image in one["screenshot"]["images"]:
            image["url"] = image["url"].replace(
                "http://localhost:9000/local-images", "https://img.combo.skin"
            )
    files = {
        "data/combo-counts.json": b"{}",
        "data/gloves/specialist/mogul.json": json.dumps([a, b]).encode(),
        "data/knives/bayonet/lore.json": json.dumps([b]).encode(),
        "data/knives/karambit/fade.json": b"[]",
    }
    assert previews.preview_keys(files, "https://img.combo.skin") == {
        # Equal ratings: the first listed, as the site shows it.
        "data/gloves/specialist/mogul.json": "og/a/v1.jpg",
        "data/knives/bayonet/lore.json": "og/b/v7.jpg",
    }
    assert previews.source_key("og/b/v7.jpg") == "combos/b/v7/1920.webp"
