# Harian: the brain

A small AI model, trained from zero, that reads everyday messages in BM and English:

| Message | What it reads |
|---|---|
| `lunch 12, petrol 50` | Two expenses: Food RM12.00, Transport RM50.00 |
| `TNB 85 due 5 Jan` | A bill of RM85.00, due 5 January |
| `call plumber tomorrow` | Something to do, tomorrow |

It runs in the browser. No message is sent anywhere.

This is part 1. Part 2 adds the private app: money, bills, tasks, diary and reminders.

## Run the website

You need Node.js 20.9 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. The trained model is included, so you don't need Python for this.

## Test it on your own messages

1. Open the **Label** page, paste your messages and mark the right answers. Aim for 200.
2. Download `real_test.jsonl`.
3. On **your own PC**, make a folder called `private` inside `ml` and put the file there. Git ignores that folder, so it is never pushed. The name must be exactly `real_test.jsonl`, not `real_test (1).jsonl`.
4. Set up Python (below) and run `python -m ml.score --real`.

The model passes if it gets the type right 90% of the time, the amount 95%, everything 80%, and beats the rules.
Add `--mistakes` to see which ones it got wrong. That prints your messages, so don't share that part.

This tests whether the model marks the right words. Turning those words into a date or an amount is ordinary code, tested by `npm test`.

## Set up Python on Windows

Needs Python 3.11 or newer. A graphics card is not needed.

```
python -m venv .venv
.venv\Scripts\python -m pip install -r ml\requirements.txt
```

In the commands below, `python` means `.venv\Scripts\python`.

## Train it again

```
python -m ml.make_data     makes the practice messages
python -m ml.train         trains, then saves ml/data/brain.pt
python -m ml.score         tests it on hand-written messages (add --final for the second set)
python -m ml.export v1     writes the file the website uses, in public/model/
npm test                   proves the website gives the same answers as Python
```

## What each file does

Read them in this order if you want to understand the model.

| File | What it does |
|---|---|
| `ml/tokens.py` | Cuts a message into words |
| `ml/make_data.py` | Builds made-up messages with their answers |
| `ml/phrases/*.txt` | The words it learns. Add your own here |
| `ml/model.py` | The network itself |
| `ml/train.py` | The training loop |
| `ml/rules.py` | Simple rules to compare against |
| `ml/score.py` | The exam |
| `ml/export.py` | Shrinks the model for the website |
| `src/brain/model.ts` | The same network, written in TypeScript |
| `src/brain/amount.ts`, `date.ts`, `split.ts` | Ordinary code for amounts, dates and several items |
| `src/brain/read.ts` | Puts it all together |

## Tests

```
npm test
npm run typecheck
python -m pytest ml
npx playwright install chromium
npm run build && npm run e2e
```
