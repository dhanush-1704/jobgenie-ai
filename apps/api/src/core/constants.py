from pathlib import Path

from src.core.config import settings

UPLOAD_DIR = Path(settings.UPLOAD_DIR)

ALLOWED_RESUME_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

MAX_RESUME_SIZE = 5 * 1024 * 1024
