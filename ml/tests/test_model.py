import torch

from ml.make_data import make_split
from ml.model import Brain, features, fnv1a, to_batch
from ml.score import load_hand, score
from ml.train import loss_for


def test_fnv1a_known_values():
    assert fnv1a("") == 0x811C9DC5 and fnv1a("a") == 0xE40C292C


def test_shapes():
    kind, category, tags = Brain()(*to_batch([["lunch", "12"], ["a", "b", "c"]]))
    assert kind.shape == (2, 6) and category.shape == (2, 8) and tags.shape == (2, 3, 7)


def test_padding_does_not_change_the_answer():
    model = Brain().eval()
    alone = model(*to_batch([["lunch", "12"]]))
    padded = model(*to_batch([["lunch", "12"], ["one"] * 20]))
    assert torch.allclose(alone[0][0], padded[0][0], atol=1e-5)
    assert torch.allclose(alone[2][0], padded[2][0, :2], atol=1e-5)


def test_size():
    assert sum(p.numel() for p in Brain().parameters()) < 650_000


def test_typo_shares_pieces():
    assert len(set(features("ayam")) & set(features("ayaam"))) >= 3


def test_can_memorise_a_few_messages():
    torch.manual_seed(0)
    rows, model = make_split("check", 32, 5), Brain()
    optimiser = torch.optim.AdamW(model.parameters(), lr=5e-3)
    for _ in range(150):
        optimiser.zero_grad()
        loss = loss_for(model, rows)
        loss.backward()
        optimiser.step()
    assert loss_for(model.eval(), rows).item() < 0.05


ROW = {"tokens": ["rm", "12", "esok"], "tags": ["B-AMOUNT", "I-AMOUNT", "B-DATE"], "type": "bill", "category": None}


def test_score():
    right = score(lambda t: {"type": "bill", "category": "food", "tags": ["O", "B-AMOUNT", "B-DATE"]}, [ROW])
    assert right["amount"] == 1 and right["all_correct"] == 1 and right["category"] is None
    wrong = score(lambda t: {"type": "bill", "category": "food", "tags": ["O", "O", "B-DATE"]}, [ROW])
    assert wrong["type"] == 1 and wrong["amount"] == 0 and wrong["all_correct"] == 0


def test_odd_line_breaks_inside_a_message(tmp_path):
    from ml.score import load_jsonl
    f = tmp_path / "x.jsonl"
    f.write_text('{"text": "a\u2028b\u0085c"}\n{"text": "d"}\r\n', "utf-8")
    assert len(load_jsonl(f)) == 2


def test_private_training_never_lands_in_public_files(tmp_path, monkeypatch):
    from ml import score
    monkeypatch.setattr(score, "HERE", tmp_path)
    assert score.model_path() == tmp_path / "data" / "brain.pt"
    (tmp_path / "private").mkdir()
    (tmp_path / "private" / "corrections_train.jsonl").write_text("{}")
    assert score.model_path() == tmp_path / "private" / "brain.pt"


def test_invented_amount_is_wrong():
    row = {"tokens": ["main", "2", "jam"], "tags": ["O"] * 3, "type": "diary", "category": None}
    assert score(lambda t: {"type": "diary", "category": "fun", "tags": ["O", "B-AMOUNT", "O"]}, [row])["amount"] == 0


def test_load_hand(tmp_path):
    f = tmp_path / "x.txt"
    f.write_text("expense/food | beli <n:nasi lemak> <a:3>\n")
    assert load_hand(f)[0]["tags"] == ["O", "B-NAME", "I-NAME", "B-AMOUNT"]
