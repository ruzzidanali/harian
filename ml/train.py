"""Teaches the brain, in two steps.

  Step 1  Train without the check phrases, to see how it copes with new words
          and how many rounds are enough.
  Step 2  Train again on everything for that many rounds. This one goes in the app.

Each round it guesses the answers for every training message, sees how wrong it
was (the "loss"), and moves its numbers slightly so it is less wrong next time.

Run:  python -m ml.train
"""

import json
import random
import sys

import torch
from torch.nn.functional import cross_entropy

from ml.make_data import CATEGORIES, HERE, TAGS, TYPES
from ml.model import Brain, to_batch
from ml.rules import rules_predict
from ml.score import load_jsonl, model_path, model_predictor, score

SKIP = -100  # tells cross_entropy "do not mark this one"


def answers(rows: list[dict]) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    words = max(len(r["tokens"]) for r in rows)
    # The right type gets 1 and the rest 0. Nonsense gets the same small share for every type: "no idea".
    kind = torch.stack([torch.eye(len(TYPES))[TYPES.index(r["type"])] if r["type"]
                        else torch.full((len(TYPES),), 1 / len(TYPES)) for r in rows])
    category = torch.tensor([CATEGORIES.index(r["category"]) if r["category"] else SKIP for r in rows])
    tags = torch.full((len(rows), words), SKIP)
    for i, r in enumerate(rows):
        tags[i, :len(r["tags"])] = torch.tensor([TAGS.index(t) for t in r["tags"]])
    return kind, category, tags


def loss_for(model: Brain, rows: list[dict]) -> torch.Tensor:
    kind, category, tags = model(*to_batch([r["tokens"] for r in rows]))
    want_kind, want_category, want_tags = answers(rows)
    loss = cross_entropy(kind, want_kind) + cross_entropy(tags.flatten(0, 1), want_tags.flatten(), ignore_index=SKIP)
    if (want_category != SKIP).any():
        loss = loss + cross_entropy(category, want_category, ignore_index=SKIP)
    return loss


def train(rows: list[dict], check: list[dict] | None, rounds: int = 30, patience: int = 4) -> tuple[Brain, int]:
    """Returns the model and its best round. With no check messages it simply runs every round."""
    torch.manual_seed(1)
    r = random.Random(1)
    rows = list(rows)
    model = Brain()
    optimiser = torch.optim.AdamW(model.parameters(), lr=1e-3)
    best, best_state, best_round, waited = -1.0, None, rounds, 0
    for round_ in range(1, rounds + 1):
        model.train()
        r.shuffle(rows)
        total = 0.0
        for i in range(0, len(rows), 64):
            loss = loss_for(model, rows[i:i + 64])
            optimiser.zero_grad()
            loss.backward()
            optimiser.step()
            total += loss.item()
        if check is None:
            print(f"round {round_:2}/{rounds}  loss {total / (len(rows) / 64):.3f}", flush=True)
            continue
        result = score(model_predictor(model.eval()), check)
        print(f"round {round_:2}  loss {total / (len(rows) / 64):.3f}  type {result['type']:.1%}  "
              f"everything right {result['all_correct']:.1%}", flush=True)
        if result["all_correct"] > best:
            best, best_round, waited = result["all_correct"], round_, 0
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
        else:
            waited += 1
            if waited == patience:  # no longer improving, so more training would only memorise
                break
    if best_state:
        model.load_state_dict(best_state)
    return model.eval(), best_round


if __name__ == "__main__":
    data, check = HERE / "data", load_jsonl(HERE / "data" / "check.jsonl")
    extra = HERE / "private" / "corrections_train.jsonl"
    public = "--public" in sys.argv  # ignore your corrections, for the model on the website
    mine = load_jsonl(extra) * 5 if extra.exists() and not public else []  # yours are real, so they count five times

    print("Step 1: how well does it cope with new words?")
    test_model, best_round = train(load_jsonl(data / "train.jsonl") + mine, check)
    reports = HERE / "private" if mine else HERE / "reports"
    reports.mkdir(exist_ok=True)
    (reports / "check.json").write_text(json.dumps(
        {"model": score(model_predictor(test_model), check), "rules": score(rules_predict, check)}, indent=2))

    print(f"\nStep 2: learn from everything for {best_round} rounds")
    model, _ = train(load_jsonl(data / "full.jsonl") + mine, None, rounds=best_round)
    torch.save(model.state_dict(), model_path(public))
    print(f"Saved {model_path(public)}. Now run: python -m ml.score")
