"""Policy source + keyword (BM25) retrieval.

The markdown file is the single source of truth: the same sections are (a) retrieved as RAG context
for the agent and (b) parsed into structured rules that the refund service ENFORCES. The LLM never
decides the window; it only explains the retrieved text.
"""
import math
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

POLICY_PATH = Path(__file__).resolve().parent.parent / "policies" / "return_policy.md"
STOP = set("the a an of to and or is are be for in on it my i me with can this that at by as from not".split())


@dataclass
class Chunk:
    title: str
    text: str
    category: str | None
    window_days: int | None
    refundable: bool | None
    tokens: list[str]


def tokenize(s: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", s.lower()) if t not in STOP]


@lru_cache
def load_chunks() -> list[Chunk]:
    raw = POLICY_PATH.read_text(encoding="utf-8")
    chunks = []
    for block in re.split(r"^## ", raw, flags=re.M)[1:]:
        title, _, body = block.partition("\n")
        meta = dict(re.findall(r"^(category|window_days|refundable):\s*(\S+)\s*$", body, flags=re.M))
        text = re.sub(r"^(category|window_days|refundable):.*\n", "", body, flags=re.M).strip()
        chunks.append(Chunk(title.strip(), text, meta.get("category"),
                            int(meta["window_days"]) if "window_days" in meta else None,
                            meta["refundable"] == "true" if "refundable" in meta else None,
                            tokenize(title + " " + text)))
    return chunks


def rules_for(category: str) -> dict:
    """Structured, enforceable rules for a category (falls back to general)."""
    by_cat = {c.category: c for c in load_chunks() if c.category}
    c = by_cat.get((category or "").lower()) or by_cat["general"]
    return {"category": c.category, "window_days": c.window_days, "refundable": c.refundable, "title": c.title}


def search(query: str, k: int = 3) -> list[dict]:
    """BM25 over policy sections, with a boost for an exact category match."""
    chunks, q = load_chunks(), tokenize(query)
    n, avg = len(chunks), sum(len(c.tokens) for c in chunks) / len(chunks)
    scored = []
    for c in chunks:
        s = 0.0
        for term in set(q):
            tf = c.tokens.count(term)
            if not tf:
                continue
            df = sum(1 for x in chunks if term in x.tokens)
            idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
            s += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * len(c.tokens) / avg))
        if c.category and c.category in q:
            s += 5
        if s > 0:
            scored.append((s, c))
    scored.sort(key=lambda x: -x[0])
    return [{"section": c.title, "text": c.text, "score": round(s, 2), "category": c.category,
             "window_days": c.window_days} for s, c in scored[:k]]
