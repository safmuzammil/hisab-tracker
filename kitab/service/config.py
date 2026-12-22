"""All settings come from environment variables, so the same image runs on
Cloud Run, Hugging Face, Oracle or a PC without code changes."""
import os


def _f(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


SERVICE_KEY = os.environ.get("KITAB_SERVICE_KEY", "")            # shared secret with Vercel
ALLOWED_ORIGINS = [o.strip() for o in os.environ.get("KITAB_ALLOWED_ORIGINS", "https://hisab-tracker.vercel.app").split(",") if o.strip()]
BUCKET = os.environ.get("KITAB_BUCKET", "hisab-1127d.firebasestorage.app")
INDEX_PREFIX = os.environ.get("KITAB_INDEX_PREFIX", "kitab/index")
LOCAL_INDEX_DIR = os.environ.get("KITAB_LOCAL_INDEX", "")         # use a folder instead of Storage (tests, PC)
EMBED_MODEL = os.environ.get("KITAB_EMBED_MODEL", "BAAI/bge-m3")
EMBED_MAX_TOKENS = int(os.environ.get("KITAB_EMBED_MAX_TOKENS", "512"))
# "onnx": the model files are read from ONNX_DIR (the Storage bucket mounted into Cloud Run), so the
# image stays small enough for Artifact Registry's free 0.5 GB. "torch": sentence-transformers (PC).
EMBED_BACKEND = os.environ.get("KITAB_EMBED_BACKEND", "torch")
ONNX_DIR = os.environ.get("KITAB_ONNX_DIR", "/models/kitab/models/bge-m3-onnx")
RERANK = os.environ.get("KITAB_RERANK", "0") == "1"
RERANK_MODEL = os.environ.get("KITAB_RERANK_MODEL", "BAAI/bge-reranker-v2-m3")
TOP_K = int(os.environ.get("KITAB_TOP_K", "8"))
# Below this cosine similarity for the best passage, and with no strong keyword
# match, the answer is "not found". Tune with the eval script.
MIN_DENSE = _f("KITAB_MIN_DENSE", 0.42)
MIN_KEYWORD_HITS = int(os.environ.get("KITAB_MIN_KEYWORD_HITS", "2"))
CORRECTION_MIN = _f("KITAB_CORRECTION_MIN", 0.80)
# Share of the meaning (embedding) score in the final ranking; the rest is the keyword score.
DENSE_WEIGHT = _f("KITAB_DENSE_WEIGHT", 0.5)
RATE_PER_MIN = int(os.environ.get("KITAB_RATE_PER_MIN", "30"))
GLOSSARY_PATH = os.environ.get("KITAB_GLOSSARY", os.path.join(os.path.dirname(__file__), "..", "glossary.yaml"))
BOOKS_PATH = os.environ.get("KITAB_BOOKS", os.path.join(os.path.dirname(__file__), "..", "books.yaml"))
# Cloud Run job that builds a book's index (same image, different command).
INDEX_JOB = os.environ.get("KITAB_INDEX_JOB", "")                 # projects/P/locations/R/jobs/kitab-index
