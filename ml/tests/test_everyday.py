"""The plainest messages must work almost every time, with the model that is in the app."""

import torch

from ml.make_data import CATEGORIES, HERE, TAGS, read_phrases
from ml.model import to_batch
from ml.score import load_model
from ml.tokens import split_tokens


def test_everyday_messages():
    model = load_model(HERE / "data" / "brain.pt")
    texts = [(f"{p} {a}{end}", a) for c in CATEGORIES for p in read_phrases(c)
             for a in ("5", "8", "12", "20", "30", "120") for end in ("", " semalam")]
    wrong = []
    for i in range(0, len(texts), 256):
        part = [(t, a, split_tokens(t)) for t, a in texts[i:i + 256]]
        with torch.no_grad():
            kind, _, tags = model(*to_batch([tok for _, _, tok in part]))
        sure = kind.softmax(-1).max(-1).values
        for j, (text, amount, tok) in enumerate(part):
            found = [w for w, g in zip(tok, tags[j].argmax(-1)) if TAGS[g].endswith("AMOUNT")]
            if found != [amount] or sure[j] < 0.6 or kind[j].argmax() > 2:
                wrong.append(text)
    assert len(wrong) / len(texts) < 0.003, wrong[:20]
