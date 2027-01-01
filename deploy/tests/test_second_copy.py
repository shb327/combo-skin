"""The backup's second copy, outside Cloudflare, with a fake age and bucket."""

import base64
import hashlib
import threading
from datetime import timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from combo_publish.bucket import R2Bucket, other_service, region_of
from combo_publish.keychain import R2Credentials
from combo_publish.settings import SettingsError, load
from tests.support import FakeBucket, World

RECIPIENT = "age1" + "q" * 58
ENDPOINT = "https://s3.eu-central-003.example.com"
COPY = {"copy_endpoint": ENDPOINT, "copy_bucket": "copies-test", "copy_recipient": RECIPIENT}
KEY_ID = "fakecopykeyid0000"
KEY = "fake-copy-secret-value-uvwxyzabcde"


def configure(world: World, **values: str) -> None:
    lines = [f'{name} = "{value}"\n' for name, value in {**COPY, **values}.items() if value]
    world.settings_path.write_text(world.settings_path.read_text() + "".join(lines))
    world.keychain.values["combo-skin-backup-copy"] = f"{KEY_ID}:{KEY}"


def test_without_the_settings_there_is_no_second_copy(world: World) -> None:
    result = world.run("backup")
    assert result.code == 0
    assert "Second copy" not in result.out
    assert world.calls("age") == []
    assert list(world.buckets.buckets) == ["backups-test"]


def test_the_dump_is_encrypted_and_uploaded_to_the_other_service(world: World) -> None:
    configure(world)
    result = world.run("backup")
    assert result.code == 0, result.err
    assert result.out.splitlines()[-1] == "OK"
    [plain] = world.buckets.buckets["backups-test"].store
    copies = world.buckets.buckets["copies-test"]
    assert list(copies.store) == [f"{plain}.age"]
    body = copies.store[f"{plain}.age"][0]
    assert body.startswith(b"age-encryption.org/v1\n") and b"PGDMP" not in body
    assert [call["argv"] for call in world.calls("age")] == [["--encrypt", "-r", RECIPIENT]]
    assert world.buckets.endpoints == {"backups-test": "", "copies-test": ENDPOINT}
    assert KEY not in result.out + result.err and KEY_ID not in result.out + result.err


@pytest.mark.parametrize("problem", ["age", "upload", "etag", "keychain"])
def test_a_failed_second_copy_fails_the_run_and_keeps_the_others(
    world: World, problem: str
) -> None:
    configure(world)
    copies = world.buckets.buckets["copies-test"] = FakeBucket()
    if problem == "age":
        world.config["age_fails"] = True
        world.write_config()
    elif problem == "upload":
        copies.fail_put = True
    elif problem == "etag":
        copies.bad_etag = {f"db/{world.now:%Y-%m-%d_%H%M%S}.dump.age"}
    else:
        del world.keychain.values["combo-skin-backup-copy"]
    result = world.run("backup")
    assert result.code == 1
    assert "Second copy failed; the dump is on this Mac and in the backup bucket" in result.err
    assert "OK" not in result.out.splitlines()
    assert len(world.buckets.buckets["backups-test"].store) == 1
    assert len(list(world.settings.backup_dir.glob("*.dump"))) == 1
    assert len(world.calls("osascript")) == 1


def test_status_tells_the_second_copy_apart(world: World) -> None:
    configure(world)
    made = world.now
    assert world.run("backup").code == 0
    world.buckets.buckets["copies-test"].fail_put = True
    world.today = (made + timedelta(days=2)).date()
    assert world.run("backup").code == 1
    lines = world.run("status").out.splitlines()
    assert lines[0].startswith("Last good backup: 0 hours ago")
    assert lines[1].startswith("Last second copy: 48 hours ago")
    assert "Warning: older than 36 hours" in lines[1]


def test_check_covers_the_second_copy(world: World) -> None:
    configure(world)
    result = world.run("check")
    assert result.code == 0, result.out
    assert "Keychain item combo-skin-backup-copy" in result.out and "age: v1.4.0" in result.out


@pytest.mark.parametrize(
    ("values", "message"),
    [
        ({"copy_bucket": ""}, "Set all of"),
        ({"copy_recipient": "AGE-SECRET-KEY-1" + "Q" * 58}, "must be an age public key"),
        ({"copy_endpoint": "http://s3.eu-central-003.example.com"}, "copy_endpoint must look like"),
        ({"copy_endpoint": "https://example"}, "copy_endpoint must look like"),
        ({"copy_bucket": "Not A Bucket"}, "copy_bucket must be"),
    ],
)
def test_bad_settings_are_refused(world: World, values: dict[str, str], message: str) -> None:
    configure(world, **values)
    with pytest.raises(SettingsError, match=message) as refused:
        load(world.settings_path)
    assert "SECRET-KEY-1" not in str(refused.value)


@pytest.mark.parametrize("key", [RECIPIENT, "age1pq1" + "q" * 1952])
def test_both_kinds_of_public_key_are_taken(world: World, key: str) -> None:
    configure(world, copy_recipient=key)
    assert load(world.settings_path).copy_recipient == key


def test_the_region_comes_from_the_endpoint() -> None:
    assert region_of(ENDPOINT) == "eu-central-003"


def test_the_upload_is_sent_at_once_with_its_checksum(monkeypatch: pytest.MonkeyPatch) -> None:
    # A service on this Mac stands in for the real one; its address names no region.
    monkeypatch.setattr("combo_publish.bucket.region_of", lambda _: "test-region")
    seen: list[tuple[str, str | None, str | None, bytes]] = []

    class Service(BaseHTTPRequestHandler):
        def do_PUT(self) -> None:
            body = self.rfile.read(int(self.headers["Content-Length"]))
            seen.append((self.path, self.headers["Expect"], self.headers["Content-MD5"], body))
            self.send_response(200)
            self.send_header("ETag", f'"{hashlib.md5(body, usedforsecurity=False).hexdigest()}"')
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *_: object) -> None: ...

    server = HTTPServer(("127.0.0.1", 0), Service)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        endpoint = f"http://127.0.0.1:{server.server_port}"
        bucket = R2Bucket.__new__(R2Bucket)
        bucket._bucket, bucket._send_md5 = "copies-test", True
        bucket._client = other_service(R2Credentials(KEY_ID, KEY), endpoint)
        etag = bucket.put("db/x.dump.age", b"sealed", "application/octet-stream", None)
    finally:
        server.shutdown()
        server.server_close()
    md5 = hashlib.md5(b"sealed", usedforsecurity=False)
    checksum = base64.b64encode(md5.digest()).decode()
    assert seen == [("/copies-test/db/x.dump.age", None, checksum, b"sealed")]
    assert etag == md5.hexdigest()
