import json
from collections import Counter
from pathlib import Path

from ml.make_data import TAGS, make_split, mark
from ml.tokens import split_tokens

FIXTURE = Path(__file__).parents[1] / "data" / "tokens_fixture.json"
TRAIN, CHECK = make_split("train", 3000, 1), make_split("check", 800, 2)


def test_tokens_match_fixture():
    for row in json.loads(FIXTURE.read_text("utf-8")):
        assert split_tokens(row["text"]) == row["tokens"], row["text"]


def test_every_token_has_a_known_tag():
    for row in TRAIN + CHECK:
        assert len(row["tokens"]) == len(row["tags"]) and set(row["tags"]) <= set(TAGS)


def test_no_pattern_is_in_both_sets():
    from ml.make_data import PATTERNS
    for kind in PATTERNS:
        assert not set(PATTERNS[kind]["train"]) & set(PATTERNS[kind]["check"]), kind


def test_same_seed_gives_same_messages():
    assert make_split("train", 200, 7) == make_split("train", 200, 7)


def test_every_type_is_common_enough():
    counts = Counter(row["type"] for row in make_split("train", 12_000, 1) if row["type"])
    assert len(counts) == 6 and min(counts.values()) >= 1200


def test_a_quantity_is_not_marked_as_money():
    from ml.make_data import fill
    import random
    made = fill("beli {q} {n} {a}", "expense", ["ayam"], random.Random(3))
    assert made[0] == ("beli", "O") and made[1][1] == "O" and made[2] == ("ayam", "B-NAME")
    assert made[3][1] == "B-AMOUNT"


def test_only_expenses_have_a_category():
    assert not any(row["type"] is None for row in CHECK)
    assert all(row["type"] == "expense" for row in TRAIN + CHECK if row["category"])
    assert all(row["category"] for row in CHECK if row["type"] == "expense")


def test_mark():
    assert mark("rm 12", "AMOUNT") == [("rm", "B-AMOUNT"), ("12", "I-AMOUNT")]
