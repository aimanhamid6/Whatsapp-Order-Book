from pathlib import Path
from uuid import uuid4

from backend.settings import settings


def store_chat_file(content: bytes) -> str:
    """Store an upload outside the public web root using a generated name."""
    root = Path(settings.upload_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    name = f"{uuid4()}.txt"
    destination = root / name
    destination.write_bytes(content)
    return str(destination)


def remove_chat_file(storage_key: str | None) -> None:
    if not storage_key:
        return
    root = Path(settings.upload_dir).resolve()
    target = Path(storage_key).resolve()
    if target.parent == root and target.exists():
        target.unlink()
