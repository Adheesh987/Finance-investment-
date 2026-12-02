"""Headline sentiment with FinBERT (ProsusAI/finbert), falling back to a finance word list if the model is unavailable."""
import os
from news import sentiment as lexicon

_pipe = None
_tried = False


def _load():
    global _pipe, _tried
    if _tried:
        return _pipe
    _tried = True
    if os.environ.get("NO_FINBERT"):
        return None
    try:
        from transformers import pipeline
        _pipe = pipeline("text-classification", model="ProsusAI/finbert", top_k=None, truncation=True, max_length=64)
        print("FinBERT loaded", flush=True)
    except Exception as e:
        print("WARN FinBERT unavailable, using lexicon:", e, flush=True)
        _pipe = None
    return _pipe


def score(texts, batch=32):
    """Return list of scores in [-1, 1] = P(positive) - P(negative)."""
    texts = [t or "" for t in texts]
    p = _load()
    if p is None:
        return [lexicon(t) for t in texts], "lexicon"
    out = []
    try:
        for i in range(0, len(texts), batch):
            for res in p(texts[i:i + batch]):
                d = {r["label"].lower(): r["score"] for r in res}
                out.append(round(d.get("positive", 0) - d.get("negative", 0), 3))
        return out, "FinBERT"
    except Exception as e:
        print("WARN FinBERT scoring failed:", e, flush=True)
        return [lexicon(t) for t in texts], "lexicon"
