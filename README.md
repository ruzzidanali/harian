# Harian

Money, bills, things to do and a diary, from one short message.

| You type | It saves |
|---|---|
| `lunch 12, petrol 50` | Two expenses: Food RM12.00, Transport RM50.00 |
| `TNB 85 due 5 Jan` | A bill of RM85.00, due 5 January |
| `call plumber tomorrow` | Something to do, tomorrow |
| `berapa belanja makan bulan ni` | The answer, added up by ordinary code |

A small AI model, trained from zero, reads the messages on your own device. No outside AI is used.

The same code runs two ways:

- **Demo** (the default): made-up data in the visitor's browser. Needs no keys.
- **Private** (`APP_MODE=private`): your real data in your own Supabase project, opened with Face ID.

## Run it on your PC

You need Node.js 20.9 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. This is the demo.

## Put the demo online

Push to GitHub and import the repository in Vercel as `harian-demo`. No environment variables. Done.

## Put your private app online

Do these in order.

**1. Database.** In Supabase, create a new project called `harian` (Singapore). Don't use Dev Data. Open the SQL Editor, paste all of `supabase/001_harian.sql` and run it once.

**2. Secrets.** On your own PC, run `npm run keys`. Save all five values in your password manager. You need `SETUP_CODE` for a new phone and `REMIND_SECRET` again in step 6, and Vercel may not show them to you later.

**3. A second Vercel project** from the same repository, called `harian`. Before the first deploy, add these for **Production only**:

| Name | Value |
|---|---|
| `APP_MODE` | `private` |
| `APP_URL` | `https://harian.ruzzidan.site` (no `/` at the end) |
| `SUPABASE_URL` | Supabase, Settings, API |
| `SUPABASE_SECRET_KEY` | Supabase, Settings, API Keys, the **secret** key. Never the publishable one |
| `SESSION_SECRET`, `SETUP_CODE`, `REMIND_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | From step 2 |

If you change any of them later, redeploy.

**4. Address.** In Vercel, add the domain `harian.ruzzidan.site`, then add the DNS record it shows you in Namecheap. Do this **before** Face ID. A passkey belongs to one address and stops working if the address changes.

**5. iPhone.** Open the address in Safari. Tap Share, then **Add to Home Screen**. Open Harian from its new icon, choose **Set up this device** and enter the setup code.

**6. Reminders.** In Harian, open Settings and tap **Turn on**. Then open `supabase/002_reminders.sql`, change the two marked values and run it in the SQL Editor. Don't save your changed copy in this folder.

### New phone, or Face ID stopped working

Choose **Set up this device** and enter the setup code. Then remove the old phone in Settings. Five wrong codes lock setup for an hour. If a stranger keeps doing that and you need to get in, run this in Supabase's SQL Editor: `update public.setup_guard set tries = 0;`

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

## Teach it from your corrections

What you save in Harian becomes training data. On your own PC:

1. In Harian, open Settings and tap **Download corrections**. Put `corrections.jsonl` in `ml/private/`.
2. Run:

```
python -m ml.pull          splits your messages: four in five for training, the rest for the exam
python -m ml.make_data
python -m ml.train         saves to ml/private/, never to a public folder
python -m ml.promote       compares the new model with the one in use
```

The exam needs at least 50 messages. Your labelled ones from the Label page count, plus one in five of what you save.

3. If the new one is good enough, it tells you to upload `mine.bin` and `mine.json` to the private `model` bucket in Supabase.

A model trained on your messages can remember parts of them, so don't share those two files.

## Train the public model again

```
python -m ml.make_data     makes the practice messages
python -m ml.train --public   trains without your corrections, then saves ml/data/brain.pt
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

The app itself:

| File | What it does |
|---|---|
| `supabase/001_harian.sql` | Tables, and every database function the app may use |
| `src/store/` | One interface, two versions: private and demo |
| `src/server/` | Face ID, the database door and notifications |
| `src/lib/` | Sums, repeating bills, questions, export |
| `src/components/app/` | The screens |

## Tests

```
npm test
npm run typecheck
python -m pytest ml
npx playwright install chromium
npm run build && npm run e2e
```
