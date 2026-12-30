"""Makes practice messages for training.

A real person's messages are private and there are not enough of them, so we
build thousands of made-up ones from two ingredients:

  1. phrase lists in ml/phrases/   ("nasi lemak", "bil air", "call plumber")
  2. sentence patterns below       ("beli {item} {amount} {past}")

Because we build each message ourselves, we already know the right answer for
every word. That answer is the "label" the model learns from.

Run:  python -m ml.make_data
"""

import json
import random
from pathlib import Path

from ml.tokens import MAX_TOKENS, split_tokens

HERE = Path(__file__).parent
TYPES = ["expense", "income", "bill", "task", "diary", "question"]
CATEGORIES = ["food", "transport", "shopping", "home", "health", "fun", "family", "other"]
# B- starts a part and I- continues it. "O" means "not important".
TAGS = ["O", "B-AMOUNT", "I-AMOUNT", "B-DATE", "I-DATE", "B-NAME", "I-NAME"]


def read_phrases(name: str) -> list[str]:
    return [p for p in (HERE / "phrases" / f"{name}.txt").read_text("utf-8").splitlines() if p]


def halves(phrases: list[str]) -> dict[str, list[str]]:
    """Keeps every 8th phrase out of training, so the check is a fair test."""
    held = phrases[7::8]
    return {"train": [p for p in phrases if p not in held], "check": held + phrases[::3], "full": phrases}


EXPENSE = {c: halves(read_phrases(c)) for c in CATEGORIES}
INCOME, BILL, TASK, DIARY = (halves(read_phrases(n)) for n in ("income", "bill", "task", "diary"))

# ---------------------------------------------------------------- patterns
# {n} name   {a} amount   {p} past date   {f} future date   {e} every month...
# {gen} a number in a product name   {bare} just a day, as in "due 5"
# {small} an amount from 1 to 60
# {q} a number that is NOT money    {t} time    {who} a person
# Pattern lists for "check" are never used in training.
PATTERNS = {
    "expense": {
        "train": [
            "{n} {a}", "{n} {a}", "{n} {a}", "{n} {a}", "{a} {n}", "{n} {a} {p}", "{p} {n} {a}",
            "beli {n} {a}", "beli {n} {a} {p}", "bayar {n} {a}", "dah bayar {n} {a}",
            "bayar {n} {a} {p}", "paid {n} {a}", "paid {a} for {n}", "spent {a} on {n}",
            "spent {a} {n} {p}", "bought {n} {a}", "bought {n} for {a} {p}", "{n} = {a}",
            "{n} - {a}", "{n} : {a}", "{n} {a} tadi", "tadi {n} {a}", "habis {a} untuk {n}",
            "{n} habis {a}", "{n} kena {a}", "{n} dengan {who} {a}", "{n} with {who} {a}",
            "beli {q} {n} {a}", "{q} {n} {a}", "{n} {q} pax {a}", "{n} {q} orang {a}",
            "{n} x{q} {a}", "{n} {q} jam {a}", "keluar duit {n} {a}", "guna {a} untuk {n}",
            "{n} harga {a}", "{n} total {a}", "aku beli {n} {a}", "i paid {a} for {n} {p}",
            "belanja {n} {a}", "belanja {who} {n} {a}", "duit {n} {a}", "{n} je {a}",
            "{a} beli {n} {p}", "dah beli {n} {a}", "{n} {a} pakai tng", "{n} {a} cash",
            "{n} {a} qr", "{n} {a} card", "{n} dekat {place} {a}", "{n} kat {place} {a} {p}",
            "{n} at {place} {a}",
            "{p} {a} {n}", "{p} bayar {n} {a}", "{p} spent {a} on {n}", "{n} {q} keping {a}", "{n} {q} bungkus {a}",
            "{n} {q} kotak {a}", "{n} {q} malam {a}", "beli {q} ketul {n} {a}", "{n} {q} cawan {a}", "{n} {q} pcs {a}",
            "just beli {n} {a}", "{n} cost {a}", "order {n} {a}", "order {n} kat {place} {a}", "{n} around {a}",
            "{n} dalam {a}", "{n} for {who} {a}", "{n} tuk {who} {a}", "settle {n} {a}", "{n} pergi {place} {a}",
            "{n} baru {a}", "{n} murah je {a}", "{n} mahal gila {a}", "main {n} {a}", "pergi {n} {a}", "tukar {n} {a}",
            "repair {n} {a}", "{n} {q} minggu {a}", "terpaksa bayar {n} {a}", "makan {n} {a}", "tengok {n} {a}",
            "{q} x {n} {a}", "{n} {gen} {a}", "beli {n} {gen} {a}", "bought {n} {gen} {a}", "{n} {q} {a}", "{n} {q} {a} {p}",
            "{n} + tip {a}", "{n} sebanyak {a}", "topup {n} {a}", "langgan {n} {a}", "{n} {a} mahal nya",
        ],
        "check": [
            "{p} beli {n} {a}", "{n} tadi {a}", "terbang {a} beli {n}", "{n} cost me {a}",
            "just paid {n} {a}", "beli {n} {q} ketul {a}", "{n} untuk {who} {a}", "dah settle {n} {a}",
            "{n} {a} {p} cash", "{n} lebih kurang {a}",
        ],
    },
    "income": {
        "train": [
            "{n} {a}", "{n} {a}", "{n} {a} {p}", "{n} {a} {p}", "{n} masuk {a}", "{n} dah masuk {a}", "{n} {a} {p}", "{p} {n} {a}",
            "dapat {n} {a}", "dapat {a} dari {n}", "dapat {a} dari {who}", "dapat {a} {n} {p}",
            "terima {n} {a}", "terima {a} {n}", "received {n} {a}", "received {a} from {who}",
            "got {a} from {n}", "got {n} {a} {p}", "got paid {a} {n}", "{a} masuk {n}",
            "{who} bayar balik {a}", "{who} paid me back {a}", "{who} transfer {a}",
            "{who} bagi {a}", "{who} gave me {a}", "{n} in {a}", "+{a} {n}", "income {n} {a}",
            "{p} masuk {n} {a}", "{p} terima {a} {n}", "{p} {who} bayar {a}", "syukur dapat {n} {a}", "baru dapat {n} {a}",
            "{n} received {a}", "{n} credit {a}", "{n} just in {a}", "{who} bayar hutang {a}", "{who} settle hutang {a}",
            "{who} pulangkan duit {a}", "guest bayar {n} {a}", "{n} dari {who} {a}", "jual {n} {a}", "jual {n} dapat {a}",
            "{n} {a} dah masuk bank", "earned {a} from {n}", "{who} pay {a}", "{n} minggu ni {a}", "untung {n} {a}",
            "duit masuk {a} {n}", "duit masuk {n} {a}", "client bayar {a} {n}", "{n} bulan ni {a}",
        ],
        "check": [
            "{n} dah dapat {a}", "alhamdulillah {n} masuk {a}", "{who} dah bayar hutang {a}",
            "just received {n} {a}", "{p} dapat {n} {a}", "{n} credited {a}",
        ],
    },
    "bill": {
        "train": [
            "{n} {a} due {f}", "{n} {a} due {f}", "{n} due {f}", "{n} due {f} {a}", "bil {n} {a} due {f}",
            "{n} {a} sebelum {f}", "bayar {n} {a} sebelum {f}", "bayar {n} sebelum {f}",
            "kena bayar {n} {a} {f}", "kena bayar {n} {a}", "kena bayar {n} {f}", "perlu bayar {n} {a} {f}",
            "bayar {n} {f}", "bayar {n} {a} {f}", "pay {n} {f}", "pay {n} {a} by {f}", "pay {n} {a} {f}",
            "{f} bayar {n} {a}", "{f} pay {n} {a}", "{f} {n} {a} due", "{f} due {n} {a}", "{n} due on {f}", "{n} bill {a} due on {f}",
            "{n} payment due {f}", "bayaran {n} {a} due {f}", "{n} kena bayar {a}", "{n} kena bayar {f}", "ingat bayar {n} {f}",
            "ingat kena bayar {n} {a} {f}", "{n} {a} tak bayar lagi", "tak bayar lagi {n} {a}", "{n} latest {f} {a}",
            "{n} due {bare}", "{n} {a} due {bare}", "{n} due {bare}", "{n} sebelum {bare}",
            "{n} deadline {f}", "deadline {n} {a} {f}", "{n} balance {a} {f}", "{n} baki {a} sebelum {f}",
            "don't forget pay {n} {a} {f}", "must pay {n} {a} {f}", "{n} next payment {f} {a}", "settle {n} {a} sebelum {f}",
            "need to pay {n} {a} {f}", "need to pay {n} {a}", "{n} {a} by {f}", "{n} {a} before {f}",
            "{n} {a} {e}", "{n} {e} {a}", "{e} {n} {a}", "bayar {n} {a} {e}", "{n} {a} {e} due {f}",
            "{n} belum bayar {a}", "belum bayar {n} {a}", "{n} not paid yet {a}", "{n} tarikh akhir {f}",
            "{n} last date {f} {a}", "{n} {a} tarikh akhir {f}", "remind bayar {n} {a} {f}",
        ],
        "check": [
            "jangan lupa bayar {n} {a} {f}", "{n} kena settle {a} sebelum {f}", "{n} payment {a} due on {f}",
            "{f} kena bayar {n} {a}", "{n} {a} belum settle", "{n} must pay by {f}",
        ],
    },
    "task": {
        "train": [
            "{n}", "{n}", "{n} {f}", "{n} {f}", "{n} {f}", "{f} {n}", "{n} {f} {t}", "{n} {t} {f}", "{n} {t}",
            "kena {n}", "kena {n} {f}", "nak {n} {f}", "need to {n}", "need to {n} {f}", "remind me to {n}",
            "remind me to {n} {f}", "remind {n} {f}", "jangan lupa {n}", "jangan lupa {n} {f}",
            "don't forget to {n}", "ingatkan aku {n} {f}", "must {n} {f}", "todo {n}", "{n} sebelum {f}",
            "{n} before {f}", "{n} by {f}", "perlu {n} {f}", "{f} kena {n}", "{f} need to {n}",
            "{f} {t} {n}", "tolong ingatkan {n}", "nak {n}", "have to {n} {f}",
            "aku nak {n} {f}", "aku kena {n}", "ingat kena {n} {f}", "plan {n} {f}", "plan to {n} {f}", "to do {n}",
            "going to {n} {f}", "{n} paling lambat {f}", "{n} deadline {f}", "{n} dengan {who} {f}", "{n} with {who} {f}",
            "{n} untuk {who} {f}", "{n} kat {place} {f}", "{n} on {f}", "i need to {n} {f}", "i should {n}", "should {n} {f}",
            "{f} plan {n}", "{f} ingat {n}", "reminder {n} {f}", "task {n} {f}", "tambah task {n}", "{n} {f} {t} kat {place}",
            "boleh ingatkan {n} {f}", "{n} pasal {who} {f}", "lepas kerja {n}", "{n} lepas kerja {f}",
        ],
        "check": [
            "ingat {n} {f}", "aku kena {n} {f} {t}", "{n} latest {f}", "to do: {n} {f}",
            "gotta {n} {f}", "{f} jangan lupa {n}", "plan nak {n} {f}",
        ],
    },
    "diary": {
        "train": [
            "{n}", "{n}", "hari ni {n}", "harini {n}", "today {n}", "{n} hari ni", "{n} today",
            "{n} dan {n}", "{n}, {n}", "{n} lepas tu {n}", "{n} then {n}", "{n} and {n}", "{n} tapi {n}",
            "{n} but {n}", "hari ni {n}, {n}", "today {n} and {n}", "pagi {n}, petang {n}",
            "{n} dengan {who}", "{n} with {who}", "diary {n}", "hari ni aku {n}", "today i {n}", "malam ni {n}",
            "semalam {n}", "petang tadi {n}", "pagi tadi {n} pastu {n}",
            "{n} {q} minit", "{n} {q} jam", "{n} {q} minutes", "{n} {q} kali", "minum {q} kopi", "main {q} jam", "lari {q} km",
            "akhirnya {n}", "aku {n}", "aku {n} hari ni", "i {n}", "it was {n}", "{n} so {n}", "{n} sampai penat", "{n} gila",
            "{n} lagi hari ni", "{n} je harini", "malam {n}, tidur awal", "{n}. {n}. {n}", "rasa {n}", "syukur {n}",
            "{n} all day", "{n} sepanjang hari", "{n} dekat {place}", "{n} at {place} with {who}", "{n} walaupun {n}",
        ],
        "check": [
            "hari ini {n} kemudian {n}", "overall {n}", "{n} sebab {n}", "aku {n} je hari ni",
            "today was {n}", "{n} because {n}",
        ],
    },
    "question": {
        "train": [
            "{w} aku belanja {g} {r}", "{w} belanja {g} {r}", "{g} {r}", "{g} {r} {w}", "total {g} {r}",
            "how much {g} {r}", "how much did i spend on {g} {r}", "how much did i spend {r}",
            "how much i spend {r}", "{w} duit keluar {r}", "{w} duit masuk {r}", "total spending {r}",
            "total belanja {r}", "{w} aku dah guna {r}", "bil apa due {r}", "bills due {r}", "what bills are due {r}",
            "apa bil {r}", "bil belum bayar", "unpaid bills", "tasks {r2}", "task {r2}", "what do i need to do {r2}",
            "apa aku kena buat {r2}", "apa task {r2}", "my tasks {r2}", "apa plan {r2}", "what did i do {r3}",
            "apa aku buat {r3}", "income {r}", "pendapatan {r}", "gaji {r} {w}", "baki {r}", "balance {r}",
            "show {g} {r}", "tunjuk {g} {r}", "senarai bil", "list bills", "list tasks", "berapa untuk {g} {r}",
        ],
        "check": [
            "{w} habis untuk {g} {r}", "spending on {g} {r}", "ada bil apa {r}", "apa yang aku kena buat {r2}",
            "what's due {r}", "do i have tasks {r2}", "{r} belanja {g} {w}", "what was my income {r}",
        ],
    },
}

# The model that goes in the app is allowed to learn from everything.
for kind_patterns in PATTERNS.values():
    kind_patterns["full"] = kind_patterns["train"] + kind_patterns["check"]

PAST = ["semalam", "kelmarin", "yesterday", "tadi pagi", "pagi tadi", "today", "hari ni", "harini",
        "last night", "malam tadi", "isnin lepas", "jumaat lepas", "sabtu lepas", "last friday",
        "last monday", "last sunday", "on monday", "2 hari lepas", "last weekend", "weekend lepas"]
MONTHS = ["jan", "feb", "mac", "mar", "apr", "april", "mei", "may", "jun", "june", "jul", "julai", "july",
          "ogos", "aug", "sep", "sept", "okt", "oct", "nov", "dis", "dec", "januari", "january", "disember",
          "february", "oktober", "october", "september", "november"]
DAYS = ["isnin", "selasa", "rabu", "khamis", "jumaat", "sabtu", "ahad", "monday", "tuesday", "wednesday",
        "thursday", "friday", "saturday", "sunday", "mon", "tue", "wed", "thu", "fri", "sat", "sun"]
EVERY = ["every month", "setiap bulan", "tiap bulan", "monthly", "bulanan", "sebulan", "every year",
         "setiap tahun", "yearly", "tahunan"]
WHO = ["ali", "abu", "siti", "mak", "ayah", "adik", "kakak", "abang", "boss", "kawan", "amir", "farah",
       "aiman", "client", "wife", "sarah", "hafiz", "along", "tunang", "family"]
PLACES = ["mall", "pasar", "kl", "banting", "klang", "office", "rumah mak", "ioi", "mid valley", "shah alam",
          "putrajaya", "kedai", "station", "melaka", "sunway"]
HOW_MUCH = ["berapa", "how much", "brp"]
GROUPS = ["makan", "food", "makanan", "transport", "minyak", "petrol", "shopping", "rumah", "home", "health",
          "kesihatan", "fun", "hiburan", "family", "keluarga", "belanja", "expenses", "perbelanjaan"]
RANGES = ["bulan ni", "bulan ini", "this month", "minggu ni", "minggu ini", "this week", "hari ni", "today",
          "bulan lepas", "last month", "minggu lepas", "last week", "tahun ni", "this year", "semalam", "?"]
RANGES_AHEAD = ["hari ni", "today", "esok", "tomorrow", "minggu ni", "this week", "?"]
RANGES_PAST = ["semalam", "yesterday", "hari ni", "today", "minggu lepas", "last week"]

# Short forms people really type.
SHORT = {"makan": "mkn", "tadi": "td", "esok": "esk", "semalam": "smlm", "hari": "hr", "dengan": "dgn",
         "untuk": "utk", "bayar": "byr", "beli": "bli", "rumah": "rmh", "yang": "yg", "kereta": "kete",
         "tak": "x", "sebelum": "sblm", "belanja": "blnja", "duit": "duet", "tomorrow": "tmr", "today": "tdy",
         "dapat": "dpt", "bulan": "bln", "minggu": "mggu", "minyak": "minyk", "kerja": "keje", "kena": "kene",
         "yesterday": "ytd", "malam": "mlm", "ayam": "aym", "jangan": "jgn", "berapa": "brape", "dah": "dh",
         "pergi": "pegi", "balik": "blk", "barang": "brg", "groceries": "grocery", "please": "pls"}

Labelled = list[tuple[str, str]]  # [(token, tag), ...]


def mark(text: str, part: str) -> Labelled:
    """Labels every token of a phrase as one part, such as NAME."""
    return [(tok, ("B-" if i == 0 else "I-") + part) for i, tok in enumerate(split_tokens(text))]


def plain(text: str) -> Labelled:
    return [(tok, "O") for tok in split_tokens(text)]


def amount(r: random.Random, big: bool) -> str:
    """Amounts written the many ways people write them."""
    top = r.choice([300, 900, 2500, 6000]) if big else r.choice([10, 20, 60, 150, 400, 1500])
    n = r.randint(max(1, top // 20), top)
    style = r.random()
    if style < 0.18:
        body = f"{n}.{r.choice(['50', '90', '00', '20', '80', '99', '45', '5', '70'])}"
    elif n >= 1000 and style < 0.40:
        body = f"{n:,}"
    elif n >= 1000 and style < 0.60:
        body = f"{n / 1000:.1f}k".replace(".0k", "k")
    else:
        body = str(n)
    look = r.random()
    if look < 0.55:
        return body
    if look < 0.80:
        return "rm" + body
    if look < 0.90:
        return "rm " + body
    return body + r.choice([" ringgit", " rm", "rm", " hengget"])


def future(r: random.Random) -> str:
    pick = r.random()
    if pick < 0.35:
        return r.choice(["esok", "tomorrow", "lusa", "hari ni", "today", "malam ni", "tonight", "esok pagi",
                         "next week", "minggu depan", "hujung bulan", "end of month", "bulan depan",
                         "next month", "weekend ni", "this weekend", "3 hari lagi", "2 minggu lagi",
                         "in 3 days", "isnin minggu depan", "5hb bulan depan"])
    if pick < 0.55:
        return r.choice(["", "", "next ", "this ", "hari "]) + r.choice(DAYS)
    if pick < 0.62:
        return r.choice(DAYS) + r.choice([" ni", " depan"])
    day, month = r.randint(1, 31), r.choice(MONTHS)
    return r.choice([f"{day} {month}", f"{day} {month}", f"{day}{month}", f"{day}hb", f"{day} hb",
                     f"{day}hb {month}", f"{day}/{r.randint(1, 12)}", f"{month} {day}",
                     f"{day}/{r.randint(1, 12)}/2027", f"{day}th"])


def fill(pattern: str, kind: str, names: list[str], r: random.Random) -> Labelled:
    out: Labelled = []
    for piece in pattern.replace("{", "\0{").replace("}", "}\0").split("\0"):
        if piece == "{n}":
            name = r.choice(names)
            out += plain(name) if kind == "diary" else mark(name, "NAME")
        elif piece == "{a}":
            out += mark(amount(r, big=kind in ("income", "bill")), "AMOUNT")
        elif piece == "{p}":
            out += mark(r.choice(PAST) if r.random() < 0.8 else f"{r.randint(1, 31)} {r.choice(MONTHS)}", "DATE")
        elif piece == "{f}":
            out += mark(future(r), "DATE")
        elif piece == "{q}":
            out += plain(str(r.randint(1, 12)))
        elif piece == "{small}":  # small whole numbers look like dates and quantities, so practise them
            out += mark(r.choice(["", "", "rm"]) + str(r.randint(1, 60)), "AMOUNT")
        elif piece == "{gen}":  # iphone 15, ps 5, series 9
            out += [(tok, "I-NAME") for tok in split_tokens(str(r.randint(2, 18)))]
        elif piece == "{bare}":  # due 5
            out += mark(str(r.randint(1, 31)), "DATE")
        elif piece == "{t}":
            hour = r.randint(1, 12)
            out += plain(r.choice([f"{hour}pm", f"{hour}am", f"pukul {hour}", f"{hour}:30", f"at {hour}", f"{hour} pagi"]))
        elif piece in ("{e}", "{who}", "{place}", "{w}", "{g}", "{r}", "{r2}", "{r3}"):
            words = {"{e}": EVERY, "{who}": WHO, "{place}": PLACES, "{w}": HOW_MUCH, "{g}": GROUPS,
                     "{r}": RANGES, "{r2}": RANGES_AHEAD, "{r3}": RANGES_PAST}[piece]
            out += plain(r.choice(words))
        else:
            out += plain(piece)
    return out


def messy(tokens: Labelled, r: random.Random) -> Labelled:
    """Adds short forms and typing mistakes to some words. Numbers stay as they are."""
    out = []
    for word, tag in tokens:
        if word in SHORT and r.random() < 0.5:
            word = SHORT[word]
        elif len(word) > 4 and word.isalpha() and r.random() < 0.25:
            i = r.randrange(1, len(word) - 1)
            word = r.choice([
                word[:i] + word[i + 1:],                          # missing letter
                word[:i] + word[i] + word[i:],                    # doubled letter
                word[:i] + word[i + 1] + word[i] + word[i + 2:],  # swapped letters
            ])
        out.append((word, tag))
    return out


def new_word(r: random.Random) -> str:
    """Invents a word such as "kelumo". It teaches the model to cope with words it has never seen."""
    return "".join(r.choice("bcdfghjklmnprstwy") + r.choice("aeiou") + r.choice(["", "", "n", "r", "ng", "k"])
                   for _ in range(r.randint(1, 3)))


def swap_name(tokens: Labelled, r: random.Random) -> Labelled:
    return [(new_word(r) if tag.endswith("NAME") and word.isalpha() else word, tag) for word, tag in tokens]


SMALL_TALK = ["hello", "hi", "hai", "ok", "okay", "test", "testing", "apa khabar", "how are you", "who are you",
              "siapa kau", "assalamualaikum", "good morning", "selamat pagi", "thank you", "terima kasih", "haha",
              "tell me a joke", "what is the meaning of life", "what is python", "siapa pm malaysia", "bye", "lol", "yes", "no"]


def nonsense(r: random.Random) -> str:
    """Things the app has no use for. The model learns to be unsure about them."""
    if r.random() < 0.4:
        return r.choice(SMALL_TALK)
    letters = "asdfghjklqwertyuiopzxcvbnm"
    word = lambda: new_word(r) if r.random() < 0.3 else "".join(r.choice(letters) for _ in range(r.randint(2, 7)))
    return " ".join(word() for _ in range(r.randint(1, 3)))


def make_split(name: str, size: int, seed: int) -> list[dict]:
    """Makes `size` labelled messages. The same seed always gives the same messages."""
    r = random.Random(seed)
    weights = {"expense": 32, "income": 17, "bill": 15, "task": 15, "diary": 12, "question": 11}
    rows = []
    while len(rows) < size:
        if name != "check" and r.random() < 0.05:
            tokens = split_tokens(nonsense(r))
            rows.append({"tokens": tokens, "tags": ["O"] * len(tokens), "type": None, "category": None, "pattern": "nonsense"})
            continue
        kind = r.choices(list(weights), weights.values())[0]
        category = r.choice(CATEGORIES) if kind == "expense" else None
        source = EXPENSE[category] if category else {"income": INCOME, "bill": BILL, "task": TASK}.get(kind, DIARY)
        index = r.randrange(len(PATTERNS[kind][name]))
        made = fill(PATTERNS[kind][name][index], kind, source[name], r)
        if r.random() < 0.30:
            made = messy(made, r)
        if name != "check" and kind in ("expense", "bill", "income") and r.random() < 0.08:
            made, category = swap_name(made, r), None  # nobody can tell the category of an invented word
        if r.random() < 0.05:
            made += plain(r.choice(["lah", "je", "haha", "ok", "thanks", "pls", "la", "huhu", "alhamdulillah"]))
        # "RM" and "?" splitting can change after a typo, so split again to be sure.
        if not made or len(made) > MAX_TOKENS or split_tokens(" ".join(t for t, _ in made)) != [t for t, _ in made]:
            continue
        rows.append({"tokens": [t for t, _ in made], "tags": [g for _, g in made], "type": kind,
                     "category": category, "pattern": f"{name}-{kind}-{index}"})
    return rows


def basics(name: str, seed: int) -> list[dict]:
    """Every phrase we know in the plainest messages, such as "dinner 20". People send these most,
    so the model must not miss any, and random picking alone would skip some."""
    r = random.Random(seed)
    rows = []
    sources = [("expense", c, EXPENSE[c][name]) for c in CATEGORIES] + [("income", None, INCOME[name])]
    for kind, category, names in sources:
        for phrase in names:
            for pattern in ("{n} {small}", "{n} {a}", "{n} {small} {p}"):
                made = fill(pattern, kind, [phrase], r)
                rows.append({"tokens": [t for t, _ in made], "tags": [g for _, g in made], "type": kind,
                             "category": category, "pattern": "basics"})
    return rows


def save(path: Path, rows: list[dict]) -> None:
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), "utf-8")


if __name__ == "__main__":
    save(HERE / "data" / "train.jsonl", make_split("train", 12_000, seed=1) + basics("train", seed=4))
    save(HERE / "data" / "full.jsonl", make_split("full", 12_000, seed=3) + basics("full", seed=5))
    save(HERE / "data" / "check.jsonl", make_split("check", 1_500, seed=2))
    print("Saved about 14,000 training messages (twice: with and without the check phrases) and 1,500 check messages in ml/data/")
