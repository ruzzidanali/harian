"""The brain: a small neural network that reads one message.

How a message goes through it:

  words  ->  pieces of each word  ->  64 numbers per word
         ->  look at each word with its neighbours (twice)
         ->  three answers: the type, the category, and a tag for every word
"""

import torch
from torch import nn

BUCKETS = 8192     # how many different word pieces it can tell apart
MAX_PIECES = 60    # most pieces kept per word
WIDTH = 96


def fnv1a(text: str) -> int:
    """Turns text into a number. Same text, same number, in Python and TypeScript."""
    h = 0x811C9DC5
    for byte in text.encode("utf-8"):
        h = ((h ^ byte) * 0x01000193) & 0xFFFFFFFF
    return h


def features(token: str) -> list[int]:
    """Cuts a word into pieces and gives each piece a number from 1 to 8191.

    "ayam" -> "<ayam>" -> <a ay ya am m> <ay aya yam am> ...
    A typo such as "aym" still shares pieces with "ayam", so the model copes.
    Numbers are described by shape, because 12.50 and 13.90 mean the same thing to us.
    """
    if token[0] in "0123456789":
        shape = "".join("0" if c in "0123456789" else c for c in token)
        digits = "".join(c for c in token if c in "0123456789")
        letters = "".join(c for c in token if c.isalpha())
        pieces = ["#num", f"#shape:{shape}", f"#digits:{len(digits)}", f"#end:{letters}"]
        if token == digits:
            pieces.append("#dayish" if len(digits) < 3 and int(digits) <= 31 else "#big")
    else:
        word = f"<{token[:20]}>"
        pieces = ["#word:" + word]
        for size in (2, 3, 4):
            pieces += [word[i:i + size] for i in range(len(word) - size + 1)]
    return [1 + fnv1a(p) % (BUCKETS - 1) for p in pieces[:MAX_PIECES]]


class Brain(nn.Module):
    def __init__(self, types: int = 6, categories: int = 8, tags: int = 7):
        super().__init__()
        self.pieces = nn.Embedding(BUCKETS, 64, padding_idx=0)
        self.widen = nn.Linear(64, WIDTH)
        self.look1 = nn.Conv1d(WIDTH, WIDTH, 3, padding=1)  # each word + 1 neighbour each side
        self.look2 = nn.Conv1d(WIDTH, WIDTH, 3, padding=1)  # now it can see 2 each side
        self.tag_head = nn.Linear(WIDTH, tags)
        self.type_head = nn.Linear(WIDTH, types)
        self.category_head = nn.Linear(WIDTH, categories)
        self.drop = nn.Dropout(0.2)  # hides random numbers in training so it can't just memorise

    def forward(self, buckets: torch.Tensor, mask: torch.Tensor):
        """buckets: [messages, words, pieces]   mask: [messages, words], 1 = real word"""
        used = (buckets > 0).unsqueeze(-1)
        x = (self.pieces(buckets) * used).sum(2) / used.sum(2).clamp(min=1)  # average the pieces
        m = mask.unsqueeze(-1).float()
        x = self.drop(torch.relu(self.widen(x))) * m
        for look in (self.look1, self.look2):
            # "x +" keeps what we knew and adds what the neighbours tell us
            x = (x + self.drop(torch.relu(look(x.transpose(1, 2)).transpose(1, 2)))) * m
        # For the whole message, keep the strongest signal from any word.
        whole = x.masked_fill(m == 0, -1e9).amax(1)
        return self.type_head(whole), self.category_head(whole), self.tag_head(x)


def to_batch(token_lists: list[list[str]]) -> tuple[torch.Tensor, torch.Tensor]:
    words = max(len(t) for t in token_lists)
    buckets = torch.zeros(len(token_lists), words, MAX_PIECES, dtype=torch.long)
    mask = torch.zeros(len(token_lists), words, dtype=torch.long)
    for i, tokens in enumerate(token_lists):
        for j, token in enumerate(tokens):
            f = features(token)
            buckets[i, j, :len(f)] = torch.tensor(f)
            mask[i, j] = 1
    return buckets, mask
