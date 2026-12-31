"""The second copy of each dump, outside Cloudflare: encrypted with `age` for a public key, in
a bucket of any S3-compatible service. The private key is never on this Mac, so this command
can make a copy and never read one."""

import hashlib

from combo_publish.app import CommandError, Deps
from combo_publish.proc import run as run_tool
from combo_publish.settings import Settings

PREFIX = "db/"
HEADER = b"age-encryption.org/v1\n"


def encrypt(deps: Deps, recipient: str, body: bytes) -> bytes:
    sealed = run_tool([deps.tools.age, "--encrypt", "-r", recipient], stdin=body, what="age")
    if not sealed.startswith(HEADER):
        raise CommandError("age did not return an encrypted file")
    return sealed


def store(deps: Deps, settings: Settings, name: str, body: bytes) -> None:
    """Encrypts a dump and uploads it. Nothing is ever deleted there: the bucket's own lifecycle
    rule does that."""
    key = f"{PREFIX}{name}.age"
    try:
        sealed = encrypt(deps, settings.copy_recipient, body)
        bucket = deps.buckets(
            settings.account_id,
            settings.copy_bucket,
            deps.r2(settings.copy_token_service),
            settings.copy_endpoint,
        )
        etag = bucket.put(key, sealed, "application/octet-stream", None)
        if etag != hashlib.md5(sealed, usedforsecurity=False).hexdigest():
            raise CommandError("the bucket stored it with an ETag that does not match")
    except Exception as error:
        raise CommandError(
            f"Second copy failed; the dump is on this Mac and in the backup bucket: {error}"
        ) from error
    deps.console.print(f"Second copy: {key}, encrypted ({len(sealed)} bytes)")
