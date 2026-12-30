"""Splits a message into small pieces ("tokens") for the model.

The website does the same job in src/brain/tokens.ts. Both must give exactly
the same answer, because the model only understands messages split this way.
ml/data/tokens_fixture.json is used to test that they agree.
"""

import re
import unicodedata

MAX_TOKENS = 32

# Order matters: the first rule that fits wins.
#   rm(?=\d)            the "rm" in "rm12", so the number becomes its own token
#   [0-9]...[a-z]*      numbers: 12  12.50  1,200  5/1  1.2k  5hb  10am
#   [^\W\d_]...         words, including short ones joined by ' or - or &
#   [?]                 a question mark is a useful clue
TOKEN = re.compile(
    r"rm(?=[0-9])|[0-9]+(?:[.,/:\-][0-9]+)*[a-z]*|[^\W\d_]+(?:['’\-&][^\W\d_]+)*|\?",
    re.IGNORECASE,
)


def split_tokens(text: str) -> list[str]:
    """"Lunch RM12.50" -> ["lunch", "rm", "12.50"]"""
    # NFKC turns look-alike characters (such as full-width digits) into normal ones.
    text = unicodedata.normalize("NFKC", text)
    return [m.group().lower() for m in TOKEN.finditer(text)][:MAX_TOKENS]
