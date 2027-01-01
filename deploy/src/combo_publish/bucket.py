"""R2 buckets through the S3 API: the public image bucket and the private backup bucket. Only
buckets named in the settings, on the account in the settings, with the token read for them. The
backup's second copy goes to another S3-compatible service, at the endpoint in the settings."""

import base64
import hashlib
from dataclasses import dataclass
from typing import Any, Protocol
from urllib.parse import urlsplit

from combo_publish.keychain import R2Credentials

# What R2 answers for an object that a bucket lock rule still protects.
LOCKED = "ObjectLockedByBucketPolicy"


class ObjectsLocked(Exception):
    """A bucket lock rule refused to delete these objects; the others asked for are deleted."""

    def __init__(self, keys: list[str]) -> None:
        super().__init__(f"Locked by the bucket: {', '.join(keys[:5])}")
        self.keys = keys


@dataclass(frozen=True)
class ObjectInfo:
    size: int
    etag: str


class Bucket(Protocol):
    def objects(self, prefix: str = "") -> dict[str, ObjectInfo]: ...

    def put(self, key: str, body: bytes, content_type: str, cache_control: str | None) -> str:
        """Stores an object and returns its ETag, without quotes."""
        ...

    def get(self, key: str) -> bytes: ...

    def delete(self, keys: list[str]) -> None:
        """Deletes objects. Raises ObjectsLocked when a bucket lock rule kept some of them."""
        ...


class BucketFactory(Protocol):
    def __call__(
        self, account_id: str, bucket: str, credentials: R2Credentials, endpoint: str = ""
    ) -> Bucket: ...


def region_of(endpoint: str) -> str:
    """The region in an endpoint such as https://s3.eu-central-003.example.com."""
    return (urlsplit(endpoint).hostname or "").split(".")[1]


def _no_expect(request: Any, **_: object) -> None:
    """Sends the body at once: Backblaze B2 closes a connection that asks first whether it may
    (`Expect: 100-continue`)."""
    request.headers.pop("Expect", None)


def other_service(credentials: R2Credentials, endpoint: str) -> Any:
    """A client for an S3-compatible service that is not R2."""
    client = _client(credentials, endpoint, region_of(endpoint))
    client.meta.events.register("before-send.s3", _no_expect)
    return client


def _client(credentials: R2Credentials, endpoint: str, region: str) -> Any:
    import boto3
    from botocore.config import Config

    return boto3.session.Session().client(
        "s3",
        endpoint_url=endpoint,
        region_name=region,
        aws_access_key_id=credentials.access_key_id,
        aws_secret_access_key=credentials.secret_access_key,
        config=Config(
            retries={"max_attempts": 5, "mode": "standard"},
            # Not every S3-compatible service takes the newer checksum headers.
            request_checksum_calculation="when_required",
        ),
    )


class R2Bucket:
    def __init__(
        self, account_id: str, bucket: str, credentials: R2Credentials, endpoint: str = ""
    ) -> None:
        self._bucket = bucket
        # A bucket that locks each new object takes only uploads with a checksum.
        self._send_md5 = bool(endpoint)
        self._client: Any = (
            other_service(credentials, endpoint)
            if endpoint
            else _client(credentials, f"https://{account_id}.r2.cloudflarestorage.com", "auto")
        )

    def objects(self, prefix: str = "") -> dict[str, ObjectInfo]:
        found: dict[str, ObjectInfo] = {}
        paginator = self._client.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=self._bucket, Prefix=prefix):
            for item in page.get("Contents", []):
                found[item["Key"]] = ObjectInfo(int(item["Size"]), str(item["ETag"]).strip('"'))
        return found

    def put(self, key: str, body: bytes, content_type: str, cache_control: str | None) -> str:
        extra = {"CacheControl": cache_control} if cache_control else {}
        if self._send_md5:
            md5 = hashlib.md5(body, usedforsecurity=False).digest()
            extra["ContentMD5"] = base64.b64encode(md5).decode()
        answer = self._client.put_object(
            Bucket=self._bucket, Key=key, Body=body, ContentType=content_type, **extra
        )
        return str(answer["ETag"]).strip('"')

    def get(self, key: str) -> bytes:
        answer = self._client.get_object(Bucket=self._bucket, Key=key)
        body: bytes = answer["Body"].read()
        return body

    def delete(self, keys: list[str]) -> None:
        locked: list[str] = []
        for start in range(0, len(keys), 1000):
            chunk = [{"Key": key} for key in keys[start : start + 1000]]
            answer = self._client.delete_objects(
                Bucket=self._bucket, Delete={"Objects": chunk, "Quiet": True}
            )
            errors = answer.get("Errors", [])
            locked += [error["Key"] for error in errors if error.get("Code") == LOCKED]
            others = [error["Key"] for error in errors if error.get("Code") != LOCKED]
            if others:
                raise RuntimeError(f"Could not delete {', '.join(others[:5])}")
        if locked:
            raise ObjectsLocked(locked)
