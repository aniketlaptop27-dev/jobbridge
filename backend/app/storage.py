"""Resume files: checked, then stored under UPLOAD_DIR with a random name.

The database only keeps the random file name, never a path from the user, so a crafted
file name can't write or read outside the upload folder.
"""

import os
import re
import secrets
from pathlib import Path

from fastapi import UploadFile, status

from app.config import get_settings
from app.errors import AppError

PDF_MAGIC = b"%PDF-"
PDF_END = b"%%EOF"
# PDF features a resume never needs, and that malicious PDFs use: scripts that run when the
# file opens, actions that launch programs, and other files hidden inside.
# The name must end there (so /JSFont or /Launcher don't count).
ACTIVE_CONTENT = re.compile(rb"/(?:JavaScript|JS|Launch|EmbeddedFile)(?![A-Za-z0-9])")
_CHUNK = 64 * 1024
_OVERLAP = 16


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


def _active_content() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "unsafe_file",
        "This PDF contains scripts or embedded files. Save it again as a plain PDF and retry.",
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
    # 4. While streaming, look for active content. Each chunk is checked together with the end
    #    of the previous one, so a marker split across two chunks is still found.
    name = f"{secrets.token_hex(16)}.pdf"
    final = settings.upload_path / name
    temp = final.with_suffix(".part")
    size = len(head)
    tail = head
    try:
        with temp.open("wb") as out:
            out.write(head)
            while chunk := await upload.read(_CHUNK):
                size += len(chunk)
                if size > limit:
                    raise _too_large(limit)
                window = tail[-_OVERLAP:] + chunk
                if ACTIVE_CONTENT.search(window):
                    raise _active_content()
                out.write(chunk)
                tail = window[-1024:]
        # 5. A complete PDF ends with %%EOF (some writers add a little after it).
        if PDF_END not in tail[-1024:]:
            raise _not_pdf()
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
