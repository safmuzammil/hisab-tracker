"""One-time: export BGE-M3 to ONNX, check it gives the same vectors, upload it to Storage.

The search server and the index job then read the model from the Storage bucket (mounted into
Cloud Run), so the server image stays under Artifact Registry's free 0.5 GB.

Run on a PC with the export tools (needs about 8 GB of free RAM and 5 GB of disk):
    py -3.12 -m pip install -r kitab/requirements-export.txt
    py -3.12 -m kitab.tools.export_onnx --out kitab-onnx --upload
"""
from __future__ import annotations

import argparse
import os
import sys

import numpy as np

SAMPLES = [
    "قال: (أقل سن الحيض تسع سنين) قمرية تقريبا",
    "فروض الوضوء ستة: النية وغسل الوجه",
    "What is the minimum age of menstruation?",
    "സ്വർണ്ണത്തിന്റെ നിസാബ് എത്ര?",
    "ويجوز القصر في السفر الطويل المباح " * 30,  # long text: checks truncation at 512 tokens
]


def export(model_name: str, out: str) -> None:
    import onnx
    import torch
    from transformers import AutoModel, AutoTokenizer
    os.makedirs(out, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(model_name)
    model = AutoModel.from_pretrained(model_name).eval()
    enc = tok(["hello world", "مرحبا"], padding=True, return_tensors="pt")
    tmp = os.path.join(out, "tmp")
    os.makedirs(tmp, exist_ok=True)
    with torch.no_grad():
        torch.onnx.export(model, (enc["input_ids"], enc["attention_mask"]), os.path.join(tmp, "model.onnx"),
                          input_names=["input_ids", "attention_mask"], output_names=["last_hidden_state"],
                          dynamic_axes={"input_ids": {0: "b", 1: "t"}, "attention_mask": {0: "b", 1: "t"},
                                        "last_hidden_state": {0: "b", 1: "t"}},
                          opset_version=17, do_constant_folding=True, dynamo=False)
    # Gather the weights into one data file next to model.onnx.
    m = onnx.load(os.path.join(tmp, "model.onnx"), load_external_data=True)
    onnx.save_model(m, os.path.join(out, "model.onnx"), save_as_external_data=True,
                    all_tensors_to_one_file=True, location="model.onnx_data", size_threshold=1024)
    tok.backend_tokenizer.save(os.path.join(out, "tokenizer.json"))
    import shutil
    shutil.rmtree(tmp, ignore_errors=True)


def check(model_name: str, out: str) -> float:
    os.environ["KITAB_EMBED_BACKEND"] = "onnx"
    from sentence_transformers import SentenceTransformer
    from kitab.service import config
    from kitab.service.embed import OnnxModel
    st = SentenceTransformer(model_name, device="cpu")
    st.max_seq_length = config.EMBED_MAX_TOKENS
    a = st.encode(SAMPLES, normalize_embeddings=True)
    b = OnnxModel(out).encode(SAMPLES, batch_size=2)
    cos = (a * b).sum(1)
    print("cosine per sample:", np.round(cos, 5).tolist())
    return float(cos.min())


def upload(out: str, bucket: str, prefix: str) -> None:
    from google.cloud import storage
    b = storage.Client().bucket(bucket)
    for name in ("tokenizer.json", "model.onnx", "model.onnx_data"):
        blob = b.blob(f"{prefix}/{name}")
        blob.chunk_size = 64 * 1024 * 1024
        print("uploading", name, os.path.getsize(os.path.join(out, name)) // (1 << 20), "MB")
        blob.upload_from_filename(os.path.join(out, name), timeout=1800)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="BAAI/bge-m3")
    ap.add_argument("--out", default="kitab-onnx")
    ap.add_argument("--upload", action="store_true")
    ap.add_argument("--bucket", default=os.environ.get("KITAB_BUCKET", "hisab-1127d.firebasestorage.app"))
    ap.add_argument("--prefix", default="kitab/models/bge-m3-onnx")
    a = ap.parse_args()
    if not os.path.exists(os.path.join(a.out, "model.onnx")):
        export(a.model, a.out)
    worst = check(a.model, a.out)
    if worst < 0.999:
        print(f"ONNX vectors differ from the original model (worst cosine {worst:.5f}); not uploading.")
        return 1
    print(f"Same vectors as the original model (worst cosine {worst:.5f}).")
    if a.upload:
        upload(a.out, a.bucket, a.prefix)
        print(f"Uploaded to gs://{a.bucket}/{a.prefix}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
