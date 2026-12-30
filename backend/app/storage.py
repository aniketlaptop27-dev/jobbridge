"""Resume uploads: read and checked here, then saved in the database with the application.

The uploaded file name is never used, so it can't point anywhere.
"""

import re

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


async def read_resume(upload: UploadFile) -> bytes:
    """Reads the upload and checks it. Returns the PDF's bytes (at most MAX_RESUME_BYTES)."""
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

    # 3. Size: read in chunks and stop as soon as the limit is passed, so an oversized
    #    upload is never read in full. At most 2 MB is held in memory.
    # 4. While reading, look for active content. Each chunk is checked together with the end
    #    of the previous one, so a marker split across two chunks is still found.
    parts = [head]
    size = len(head)
    tail = head
    while chunk := await upload.read(_CHUNK):
        size += len(chunk)
        if size > limit:
            raise _too_large(limit)
        window = tail[-_OVERLAP:] + chunk
        if ACTIVE_CONTENT.search(window):
            raise _active_content()
        parts.append(chunk)
        tail = window[-1024:]
    # 5. A complete PDF ends with %%EOF (some writers add a little after it).
    if PDF_END not in tail[-1024:]:
        raise _not_pdf()
    return b"".join(parts)
