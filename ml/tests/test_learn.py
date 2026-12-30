import json

from ml.export import write
from ml.model import Brain
from ml.promote import better
from ml.pull import for_exam, pull
from ml.score import load_jsonl


def row(i, item=0, words=None):
    return {"id": f"m{i}:{item}", "tokens": words or ["w", str(i)], "tags": ["O", "O"], "type": "task", "category": None}


def test_a_message_is_never_in_both(tmp_path):
    rows = [row(i, item) for i in range(200) for item in (0, 1)] + [row(900 + i, 0, ["same", "words"]) for i in range(30)]
    (tmp_path / "corrections.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows))
    (tmp_path / "real_test.jsonl").write_text(json.dumps({**row(0, 0, ["mine", "1"]), "id": None} | {}) .replace('"id": null, ', "") + "\n")
    counts = pull(tmp_path)
    assert pull(tmp_path) == counts  # doing it twice adds nothing
    train, exam = load_jsonl(tmp_path / "corrections_train.jsonl"), load_jsonl(tmp_path / "real_test.jsonl")
    assert not {str(r["tokens"]) for r in train} & {str(r["tokens"]) for r in exam}
    assert not {r["id"].split(":")[0] for r in train} & {r["id"].split(":")[0] for r in exam if "id" in r}
    assert exam[0]["tokens"] == ["mine", "1"] and 40 < len(exam) < 140


def test_same_side_every_time():
    assert for_exam("abc:0") == for_exam("abc:7")


def test_a_worse_model_is_refused():
    s = lambda a, b: {"all_correct": a, "amount": b}
    assert better(s(0.8, 0.9), s(0.8, 0.9)) and better(s(0.8, 0.9), s(0.9, 0.95))
    assert not better(s(0.8, 0.9), s(0.79, 1.0)) and not better(s(0.8, 0.9), s(0.9, 0.89))


def test_write(tmp_path):
    size = write(Brain(), tmp_path, "mine")
    assert size == (tmp_path / "mine.bin").stat().st_size and json.loads((tmp_path / "mine.json").read_text())["version"].startswith("mine-")
