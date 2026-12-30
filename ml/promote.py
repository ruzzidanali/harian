"""Decides if your newly trained model is good enough to use.

Run after ml.pull, ml.make_data and ml.train:

  python -m ml.promote

Both models sit the same exam: your real messages. The new one is accepted only if it
gets at least as many right, both overall and on amounts.
"""

import shutil
import sys

from ml.export import write
from ml.make_data import HERE
from ml.score import load_jsonl, load_model, model_predictor, score


def better(old: dict, new: dict) -> bool:
    return new["all_correct"] >= old["all_correct"] and new["amount"] >= old["amount"]


if __name__ == "__main__":
    folder = HERE / "private"
    exam, new_path, now_path = folder / "real_test.jsonl", folder / "brain.pt", folder / "in_use.pt"
    if not exam.exists() or not new_path.exists():
        sys.exit("Run python -m ml.pull and python -m ml.train first.")
    rows = load_jsonl(exam)
    if len(rows) < 50:
        sys.exit(f"The exam has {len(rows)} messages. It needs at least 50 to be fair.")
    old = score(model_predictor(load_model(now_path if now_path.exists() else HERE / "data" / "brain.pt")), rows)
    new = score(model_predictor(load_model(new_path)), rows)
    for name, s in (("In use", old), ("New", new)):
        print(f"{name:7} everything right {s['all_correct']:.1%}   amount {s['amount']:.1%}   type {s['type']:.1%}")
    if not better(old, new):
        sys.exit("\nKeep the one you have. The new model is not better.")
    shutil.copy(new_path, now_path)
    write(load_model(new_path), folder, "mine")
    print("\nThe new model is good. In Supabase, open Storage, then the private bucket called model,")
    print("and upload mine.bin and mine.json from ml/private. Then reopen Harian.")
