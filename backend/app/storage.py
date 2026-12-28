"""Resume files: checked, then stored under UPLOAD_DIR with a random name.

The database only keeps the random file name, never a path from the user, so a crafted
file name can't write or read outside the upload folder.
"""

import os
import secrets
from pathlib import Path

from fastapi import UploadFile, status

from app.config import get_settings
from app.errors import AppError

PDF_MAGIC = b"%PDF-"
_CHUNK = 64 * 1024


def _too_large(limit: int) -> AppError:
    return AppError(
        status.HTTP_413_CONTENT_TOO_LARGE,
        "file_too_large",
        f"Resume must be {limit // (1024 * 1024)} MB or smaller",
    )


def _not_pdf() -> AppError:
    return AppError(
        status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
        "unsupported_file_type",
        "Resume must be a PDF file",
    )


async def save_resume(upload: UploadFile) -> str:
    """Validates the upload and stores it. Returns the stored file name."""
    settings = get_settings()
    limit = settings.max_resume_bytes

    # 1. What the browser says it is. Cheap, but easy to fake, so not enough alone.
    if upload.content_type != "application/pdf":
        raise _not_pdf()

    # 2. What the bytes say it is: every PDF starts with "%PDF-".
    head = await upload.read(len(PDF_MAGIC))
    if not head:
        raise AppError(status.HTTP_422_UNPROCESSABLE_CONTENT, "empty_file", "Resume file is empty")
    if head != PDF_MAGIC:
        raise _not_pdf()

    # 3. Size: stream to a temp file and stop as soon as the limit is passed,
    #    so a huge upload is never held in memory.
    name = f"{secrets.token_hex(16)}.pdf"
    final = settings.upload_path / name
    temp = final.with_suffix(".part")
    size = len(head)
    try:
        with temp.open("wb") as out:
            out.write(head)
            while chunk := await upload.read(_CHUNK):
                size += len(chunk)
                if size > limit:
                    raise _too_large(limit)
                out.write(chunk)
        os.replace(temp, final)
    finally:
        temp.unlink(missing_ok=True)
    return name


def resume_path(name: str) -> Path:
    """Absolute path of a stored resume. Refuses anything that isn't a plain file name."""
    if Path(name).name != name or not name.endswith(".pdf"):
        raise ValueError("invalid stored resume name")
    return get_settings().upload_path / name


def delete_resume(name: str) -> None:
    resume_path(name).unlink(missing_ok=True)
