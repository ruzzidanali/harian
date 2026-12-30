"""Adds your corrections to the training data and the exam.

In Harian: Settings, "Download corrections". Put corrections.jsonl in ml/private/, then:

  python -m ml.pull

Every fifth message goes to the exam and the rest to training. A message is always
sent to the same side, so the model never trains on its own exam.
"""

import json
import sys
from pathlib import Path

from ml.make_data import HERE, save
from ml.model import fnv1a
from ml.score import load_jsonl


def for_exam(example_id: str) -> bool:
    # Items from one message stay together. The part after ":" is the item number.
    return fnv1a(example_id.split(":")[0]) % 5 == 0


def pull(folder: Path) -> tuple[int, int]:
    rows = load_jsonl(folder / "corrections.jsonl")
    train = [r for r in rows if not for_exam(r["id"])]
    exam = [r for r in rows if for_exam(r["id"])]
    # The same words may have been sent twice, so keep exam sentences out of training too.
    hidden = {json.dumps(r["tokens"]) for r in exam}
    path = folder / "real_test.jsonl"
    labelled = [r for r in load_jsonl(path) if "id" not in r] if path.exists() else []
    hidden |= {json.dumps(r["tokens"]) for r in labelled}
    train = [r for r in train if json.dumps(r["tokens"]) not in hidden]
    save(folder / "corrections_train.jsonl", train)
    save(path, labelled + exam)
    return len(train), len(labelled) + len(exam)


if __name__ == "__main__":
    folder = HERE / "private"
    if not (folder / "corrections.jsonl").exists():
        sys.exit(f"Put corrections.jsonl here first: {folder}")
    print("Training: %d of your messages. Exam: %d." % pull(folder))
