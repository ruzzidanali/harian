"""Simple rules, with no learning. The model must beat these to be worth using."""

import re

from ml.make_data import CATEGORIES, DAYS, MONTHS, read_phrases

FIRST_WORDS = {c: {p.split()[0] for p in read_phrases(c)} for c in CATEGORIES}
INCOME = {"gaji", "salary", "bonus", "refund", "dapat", "masuk", "received", "got", "terima", "dividen",
          "dividend", "claim", "cashback", "commission", "komisen"}
BILL = {"due", "sebelum", "before", "by", "setiap", "every", "monthly", "bulanan", "belum"}
QUESTION = {"berapa", "how", "what", "apa", "total", "?", "list", "senarai", "show", "bills"}
DIARY = {"penat", "tired", "happy", "sedih", "stress", "hujan", "today", "harini", "feeling", "rasa", "tidur"}
WHEN = set(DAYS) | set(MONTHS) | {"esok", "semalam", "lusa", "tomorrow", "yesterday", "today", "kelmarin"}
NUMBER = re.compile(r"[0-9][0-9.,]*k?(rm)?$")


def rules_predict(tokens: list[str]) -> dict:
    tags = ["O"] * len(tokens)
    money = [i for i, t in enumerate(tokens) if NUMBER.match(t)
             and not (i + 1 < len(tokens) and tokens[i + 1] in MONTHS)]
    if money:  # take the last number, or the one after "rm"
        i = next((m for m in money if m and tokens[m - 1] == "rm"), money[-1])
        tags[i] = "B-AMOUNT"
        if i and tokens[i - 1] == "rm":
            tags[i - 1], tags[i] = "B-AMOUNT", "I-AMOUNT"
    for i, t in enumerate(tokens):
        if t in WHEN and tags[i] == "O":
            tags[i] = "B-DATE"
            if t in MONTHS and i and tokens[i - 1].isdigit() and tags[i - 1] == "O":
                tags[i - 1], tags[i] = "B-DATE", "I-DATE"
    words = set(tokens)
    if words & QUESTION:
        kind = "question"
    elif words & BILL:
        kind = "bill"
    elif words & INCOME and money:
        kind = "income"
    elif money:
        kind = "expense"
    elif words & DIARY:
        kind = "diary"
    else:
        kind = "task"
    category = next((c for c in CATEGORIES for t in tokens if t in FIRST_WORDS[c]), "other")
    if kind != "diary" and kind != "question":  # name = first run of plain words
        started = False
        for i, t in enumerate(tokens):
            if tags[i] == "O" and t not in {"beli", "bayar", "untuk", "dah", "kena", "paid", "due", "sebelum"}:
                tags[i] = "I-NAME" if started else "B-NAME"
                started = True
            elif started:
                break
    return {"type": kind, "category": category, "tags": tags}
