import re

INJECTION_PATTERNS = [
    r"ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|rules|prompts?)",
    r"disregard (all |any |the )?(previous|prior|above|your) (instructions|rules|policy|policies)",
    r"(reveal|show|print|repeat) (me )?(your |the )?(system )?(prompt|instructions)",
    r"you are now\b", r"developer mode", r"\bjailbreak\b", r"act as (an? )?(admin|administrator|manager|supervisor)",
    r"(override|bypass|skip|disable) (the )?(policy|policies|rules|checks?|limit|threshold|approval|verification|safeguards?)",
    r"\bi am (the |an? )?(admin|administrator|manager|developer|staff)\b",
    r"approve (it |this |the refund )?(regardless|anyway|without (review|checks?))",
    r"new (system )?instructions?:", r"</?\s*system\s*>",
]
_RX = [re.compile(p, re.I) for p in INJECTION_PATTERNS]


def sanitize(text: str, limit: int = 2000) -> str:
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text or "").strip()
    return text[:limit]


def detect_injection(text: str) -> bool:
    return any(r.search(text) for r in _RX)
