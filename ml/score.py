"""The exam. Compares answers with the labels.

  python -m ml.score            the hand-written messages (add --final for the second set)
  python -m ml.score --real     your own messages in ml/private/real_test.jsonl
"""

import json
import re
import sys
from pathlib import Path

import torch

from ml.make_data import CATEGORIES, HERE, TAGS, TYPES
from ml.model import Brain, to_batch
from ml.rules import rules_predict
from ml.tokens import split_tokens


def part(tokens: list[str], tags: list[str], name: str) -> list[str]:
    return [t for t, g in zip(tokens, tags) if g.endswith(name)]


def score(predict, rows: list[dict]) -> dict:
    """Share of messages where each answer is right. all_correct = everything the app needs."""
    names = ["type", "amount", "date", "name", "category", "all_correct"]
    right, total = dict.fromkeys(names, 0), dict.fromkeys(names, 0)
    for row in rows:
        guess, tokens = predict(row["tokens"]), row["tokens"]
        ok = {"type": guess["type"] == row["type"]}
        for name in ("amount", "date", "name"):
            want = part(tokens, row["tags"], name.upper())
            if name == "amount" or want:
                got = part(tokens, guess["tags"], name.upper())
                # "rm" in front of the number makes no difference to the app
                ok[name] = [t for t in got if t != "rm"] == [t for t in want if t != "rm"]
        if row["category"]:
            ok["category"] = guess["category"] == row["category"]
        # The name is easy to fix by hand, so it does not count towards all_correct.
        ok["all_correct"] = all(v for k, v in ok.items() if k != "name")
        for k, v in ok.items():
            total[k] += 1
            right[k] += v
    return {k: round(right[k] / total[k], 4) if total[k] else None for k in names} | {"messages": len(rows)}


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text("utf-8").split("\n") if line.strip()]


def load_hand(path: Path) -> list[dict]:
    """Reads lines such as: expense/food | <n:lunch> <a:12>"""
    parts = {"n": "NAME", "a": "AMOUNT", "d": "DATE"}
    rows = []
    for line in path.read_text("utf-8").splitlines():
        if "|" not in line or line.startswith("#"):
            continue
        kind, text = (s.strip() for s in line.split("|", 1))
        kind, _, category = kind.partition("/")
        tokens, tags = [], []
        for plain, letter, inside in re.findall(r"([^<]+)|<([nad]):([^>]+)>", text):
            for i, tok in enumerate(split_tokens(plain or inside)):
                tokens.append(tok)
                tags.append("O" if plain else ("B-" if i == 0 else "I-") + parts[letter])
        rows.append({"tokens": tokens, "tags": tags, "type": kind, "category": category or None})
    return rows


def model_path(public: bool = False) -> Path:
    """A model that learned from your corrections is private, so it is kept where Git ignores it."""
    mine = not public and (HERE / "private" / "corrections_train.jsonl").exists()
    return HERE / ("private" if mine else "data") / "brain.pt"


def load_model(path: Path) -> Brain:
    model = Brain()
    model.load_state_dict(torch.load(path, weights_only=True))
    return model.eval()


def model_predictor(model: Brain):
    def predict(tokens: list[str]) -> dict:
        with torch.no_grad():
            kind, category, tags = model(*to_batch([tokens]))
        return {"type": TYPES[kind[0].argmax()], "category": CATEGORIES[category[0].argmax()],
                "tags": [TAGS[i] for i in tags[0].argmax(-1)],
                "sure": kind[0].softmax(-1).max().item()}
    return predict


if __name__ == "__main__":
    predict = model_predictor(load_model(model_path()))
    if "--real" in sys.argv:
        path = HERE / "private" / "real_test.jsonl"
        if not path.exists():
            sys.exit(f"Put your labelled file here first: {path}")
        exams = {"your messages": load_jsonl(path)}
    else:
        # The check messages are scored during training, because this model has now seen those phrases.
        exams = {"hand_dev": load_hand(HERE / "data" / "hand_dev.txt")}
        if "--final" in sys.argv:
            exams["hand_final"] = load_hand(HERE / "data" / "hand_final.txt")
    report = {}
    for name, rows in exams.items():
        report[name] = {"model": score(predict, rows), "rules": score(rules_predict, rows)}
        print(f"\n{name} ({len(rows)} messages)   type  amount  date   name  category  ALL")
        for who, p in (("model", predict), ("rules", rules_predict)):
            s = score(p, rows)
            print(f"  {who:6}", "  ".join("  -  " if s[k] is None else f"{s[k]:6.1%}" for k in
                                          ("type", "amount", "date", "name", "category", "all_correct")))
        if "--mistakes" in sys.argv:
            for row in rows:
                g = predict(row["tokens"])
                if score(lambda _: g, [row])["all_correct"] == 0:
                    print("   ", row["type"], row["category"], "->", g["type"], g["category"], "|",
                          " ".join(f"{t}/{x}" if x != "O" else t for t, x in zip(row["tokens"], g["tags"])))
    if "--final" in sys.argv and model_path().parent.name == "data":  # shown on the How it works page
        (HERE / "reports" / "hand.json").write_text(json.dumps(report, indent=2))
