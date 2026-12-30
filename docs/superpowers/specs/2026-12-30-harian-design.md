# Harian: design

**Status:** approved 30 December 2026. Parts 1 and 2 are built. "Harian" (daily) is a working name. This replaces the Ofis software office plan.

## Intent
A private app on Ruzzidan's iPhone that keeps track of money in and out, bills, tasks and a short diary from quick messages like "lunch 12". A small AI model that he trains himself reads the messages. A demo with made-up data goes on his portfolio.

**It fails if** logging takes longer than typing the message and one tap, if anyone else can see the real data, or if the model looks clever but is worse than simple rules.

## In v1
- **Today:** tasks, bills due, today's spending, message box.
- **Message box:** the model fills in a card, he confirms or corrects it, then it saves. Several items in one message work: "lunch 12, petrol 50".
- **Money:** monthly in, out and by category. **Bills:** once, monthly or yearly. **Tasks. Diary.**
- **Questions:** a fixed set, such as "food this month" and "bills due this week". Code does all the sums.
- **Reminders:** morning brief and night check-in as notifications.
- **Export:** everything as CSV and JSON.
- **Demo:** the same app with made-up data, plus a page explaining the model.

## Not in v1
Gemini or any outside AI, receipt photos, bank statements, free conversation, homestay and wedding budgets, tax relief, the 3D office.

## Approaches considered
1. **Own small model, running in the app (picked).** Private and free to run. Only understands the jobs it was trained for.
2. Paid Gemini. Understands more and reads receipts, but costs money and sends financial data out.
3. Fine-tuned open chat model. Good next step, but Vercel cannot host it.

For the app, a **private web app** was picked over a native iPhone app: no Mac or paid developer account needed.

## The model
It reads one message and gives: the type (expense, income, bill, task, diary, question), the category, and which words are the amount, date and name. Normal code turns "esok" or "5 jan" into a date and "1.2k" into RM1,200.

It is built from zero in PyTorch, about 600,000 numbers, under 1.5 MB. It runs on the phone in TypeScript written for this project. If it is less than 60% sure, it asks.

**Training data:** 12,000 made-up BM, English and Manglish messages. **Final exam:** 200 real messages written by Ruzzidan, never used for training.

**Pass marks on the final exam:** right type 90%, right amount 95%, everything right 80%, and better than simple rules. If it does not beat the rules, the app uses the rules until it does. With 200 messages, scores can be off by about 4 to 6 points.

**Improving:** corrections are saved. Every fifth one joins the exam and the rest join the training data. A new model is used only if it does not score worse.

## Privacy
- One user. No sign-up. Unlock with Face ID (a passkey). It locks after 12 hours without use.
- Its own Supabase project, separate from Dev Data. Only the server can read it.
- Notifications never show amounts.
- Real messages, corrections and the model trained on them never go to GitHub. That model sits in private storage.
- Personal training runs on his own PC, not Google Colab.
- The demo is a separate deployment with no database keys at all.

## Database
| Table | Holds |
|---|---|
| `money` | Each amount in or out, stored in sen |
| `bills` | Name, amount, next due date, how often it repeats |
| `tasks` | Things to do, due date, done or not |
| `diary` | One entry per day |
| `messages` | What he typed, what the model guessed, what he confirmed |
| `devices` | Face ID passkeys and notification settings |
