"""The ONNX embedder with a tiny stand-in model: same code path as BGE-M3 on Cloud Run."""
import numpy as np
import pytest

onnx = pytest.importorskip("onnx")
pytest.importorskip("onnxruntime")
tokenizers = pytest.importorskip("tokenizers")


def make_model(folder, vocab):
    from onnx import TensorProto, helper, numpy_helper
    from tokenizers import Tokenizer, models, pre_tokenizers
    rng = np.random.default_rng(0)
    emb = rng.normal(size=(len(vocab), 8)).astype(np.float32)
    g = helper.make_graph(
        [helper.make_node("Gather", ["E", "input_ids"], ["last_hidden_state"])], "tiny",
        [helper.make_tensor_value_info("input_ids", TensorProto.INT64, ["b", "t"]),
         helper.make_tensor_value_info("attention_mask", TensorProto.INT64, ["b", "t"])],
        [helper.make_tensor_value_info("last_hidden_state", TensorProto.FLOAT, ["b", "t", 8])],
        [numpy_helper.from_array(emb, "E")])
    m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)])
    m.ir_version = 8
    onnx.save(m, str(folder / "model.onnx"))
    tok = Tokenizer(models.WordLevel(vocab, unk_token="<unk>"))
    tok.pre_tokenizer = pre_tokenizers.Whitespace()
    tok.save(str(folder / "tokenizer.json"))
    return emb


def test_onnx_embedder_uses_first_token_and_normalizes(tmp_path):
    from kitab.service.embed import OnnxModel
    vocab = {"<s>": 0, "<pad>": 1, "<unk>": 2, "الحيض": 3, "الوضوء": 4, "نصاب": 5}
    emb = make_model(tmp_path, vocab)
    m = OnnxModel(str(tmp_path))
    texts = ["نصاب الوضوء الحيض", "الحيض", "الوضوء نصاب"]
    seen = []
    v = m.encode(texts, batch_size=2, progress=lambda d, n: seen.append((d, n)))
    assert v.shape == (3, 8)
    for t, row in zip(texts, v):
        first = emb[vocab[t.split()[0]]]
        assert np.allclose(row, first / np.linalg.norm(first), atol=1e-5)  # order kept despite length sorting
    assert seen[-1] == (3, 3)
