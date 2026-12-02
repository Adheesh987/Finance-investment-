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


def score(texts, batch=32, cache_path=None):
    """Return list of scores in [-1, 1] = P(positive) - P(negative).
    Headlines repeat across runs, so scores are cached by title and only new ones go through the model."""
    import json
    texts = [t or "" for t in texts]
    p = _load()
    if p is None:
        return [lexicon(t) for t in texts], "lexicon"
    cache_path = cache_path or os.path.join(os.environ.get("CACHE_DIR", ".cache"), "finbert.json")
    try:
        cache = json.load(open(cache_path))
    except Exception:
        cache = {}
    todo = [t for t in dict.fromkeys(texts) if t and t not in cache]
    try:
        for i in range(0, len(todo), batch):
            chunk = todo[i:i + batch]
            for t, res in zip(chunk, p(chunk)):
                d = {r["label"].lower(): r["score"] for r in res}
                cache[t] = round(d.get("positive", 0) - d.get("negative", 0), 3)
        print(f"FinBERT scored {len(todo)} new headlines ({len(texts)} total)", flush=True)
        if len(cache) > 30000:
            cache = dict(list(cache.items())[-20000:])
        json.dump(cache, open(cache_path, "w"))
        return [cache.get(t, 0.0) for t in texts], "FinBERT"
    except Exception as e:
        print("WARN FinBERT scoring failed:", e, flush=True)
        return [lexicon(t) for t in texts], "lexicon"
