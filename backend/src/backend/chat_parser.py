import re
from datetime import datetime


_MESSAGE_START = re.compile(
    r"^\[?(?P<date>\d{1,2}[/. -]\d{1,2}[/. -]\d{2,4}),?\s+"
    r"(?P<time>\d{1,2}:\d{2}(?::\d{2})?(?:\s?[APMapm]{2})?)\]?\s+-\s+"
    r"(?P<content>.*)$"
)

_DATE_FORMATS = (
    "%d/%m/%y %I:%M %p", "%d/%m/%Y %I:%M %p",
    "%m/%d/%y %I:%M %p", "%m/%d/%Y %I:%M %p",
    "%d/%m/%y %H:%M", "%d/%m/%Y %H:%M",
    "%m/%d/%y %H:%M", "%m/%d/%Y %H:%M",
    "%d/%m/%y %H:%M:%S", "%d/%m/%Y %H:%M:%S",
    "%m/%d/%y %H:%M:%S", "%m/%d/%Y %H:%M:%S",
)


def _parse_datetime(date_text: str, time_text: str) -> datetime | None:
    normalized = f"{date_text.replace('.', '/')} {time_text.upper().replace('  ', ' ').strip()}"
    for date_format in _DATE_FORMATS:
        try:
            return datetime.strptime(normalized, date_format)
        except ValueError:
            continue
    return None


def parse_whatsapp_export(text: str) -> tuple[list[dict], list[str]]:
    """Parse common WhatsApp TXT exports, retaining continuation lines."""
    messages: list[dict] = []
    warnings: list[str] = []
    current: dict | None = None
    unparsed_lines = 0

    for line_number, raw_line in enumerate(text.splitlines(), start=1):
        match = _MESSAGE_START.match(raw_line)
        if match:
            if current:
                messages.append(current)
            content = match.group("content")
            sender, separator, body = content.partition(": ")
            current = {
                "line_number": line_number,
                "sent_at": _parse_datetime(match.group("date"), match.group("time")),
                "sender": sender.strip() if separator else None,
                "body": body if separator else content,
            }
        elif current and raw_line.strip():
            current["body"] += "\n" + raw_line
        elif raw_line.strip():
            unparsed_lines += 1
            messages.append({
                "line_number": line_number,
                "sent_at": None,
                "sender": None,
                "body": raw_line,
            })

    if current:
        messages.append(current)
    if unparsed_lines:
        warnings.append(f"{unparsed_lines} line(s) did not match a dated WhatsApp message format and were kept as-is.")
    if not messages:
        warnings.append("No messages were found in the uploaded file.")
    return messages, warnings
