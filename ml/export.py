"""Saves the brain in a small file the website can read.

Each number is stored in 2 bytes instead of 4. That halves the download and
changes the answers by almost nothing.

Run:  python -m ml.export v1
"""

import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import torch

from ml.make_data import CATEGORIES, HERE, TAGS, TYPES
from ml.model import Brain, to_batch
from ml.score import load_hand, load_jsonl, load_model

ROOT = HERE.parent


def write(model: Brain, out: Path, version: str) -> int:
    """Writes the two files. Also rounds the model's own numbers, so later answers match the file."""
    out.mkdir(parents=True, exist_ok=True)
    blocks, data, start = [], b"", 0
    for name, tensor in model.state_dict().items():
        half = tensor.numpy().astype("<f2")
        blocks.append({"name": name, "shape": list(half.shape), "start": start, "length": half.size})
        data += half.tobytes()
        start += half.size
        tensor.copy_(torch.from_numpy(half.astype(np.float32)))
    (out / f"{version}.bin").write_bytes(data)
    (out / f"{version}.json").write_text(json.dumps(
        {"version": f"{version}-{hashlib.sha256(data).hexdigest()[:8]}", "types": TYPES, "categories": CATEGORIES,
         "tags": TAGS, "blocks": blocks}))
    return len(data)


def export(version: str) -> None:
    model = load_model(HERE / "data" / "brain.pt")  # never the private one: public/ is on the internet
    size = write(model, ROOT / "public" / "model", version)

    # 200 example answers, so a test can prove the website gives the same ones.
    rows = load_hand(HERE / "data" / "hand_dev.txt") + load_jsonl(HERE / "data" / "check.jsonl")[:140]
    examples = []
    for row in rows:
        with torch.no_grad():
            kind, category, tags = model(*to_batch([row["tokens"]]))
        examples.append({"tokens": row["tokens"], "type": TYPES[kind[0].argmax()],
                         "sure": kind[0].softmax(-1).max().item(), "typeScores": kind[0].tolist(),
                         "category": CATEGORIES[category[0].argmax()], "tags": [TAGS[i] for i in tags[0].argmax(-1)]})
    (HERE / "data" / "examples_fixture.json").write_text(json.dumps(examples, ensure_ascii=False))
    print(f"Saved public/model/{version}.bin ({size / 1e6:.2f} MB) and {len(examples)} examples")


if __name__ == "__main__":
    export(sys.argv[1] if len(sys.argv) > 1 else "v1")
