# Wine Cellar

A phone-first web app for the family's wine: label photos read by Claude, one
record per wine and vintage with a bottle count, Family and personal cellars,
Drink / Sell / Archive with Halliday-style scores and notes. Vanilla HTML, CSS
and JavaScript (ES modules, no build step), published on GitHub Pages, backed
by Supabase.

## Who you are working with

@PREFERENCES.md

That file is Ben's own, shared across his projects. Where it and this file
disagree, this file wins. Decided for this app (16 Dec 2026): no red anywhere,
deep plum for actions and burnt amber for deletes, errors and estimates; the
main user is on an iPhone; Ben also uses it on his PC.

## Files

| Path | What it is |
|---|---|
| `index.html`, `app.css` | The page and the look: Field CRM's layout (white cards, 3px stripe, chips, segmented controls) in wine colours |
| `js/app.js` | Every screen: Cellar (home), a wine (view, edit, add), Family, Help, About, Join; sheets for Drink, Sell, Archive, sort and filter; full-screen search |
| `js/store.js` | The data: a copy on the device (IndexedDB `winecellar`), an outbox of changes sent when there's signal, Supabase calls; `?demo` swaps Supabase for a made-up family in the browser |
| `js/logic.js` | Pure helpers (lists, sorting, Halliday bands, duplicates, applying a label reading, CSV). Tested by `tests/logic.test.mjs` |
| `js/config.js` | `APP_VERSION`, the Supabase address and its publishable key (public by design; never a secret key) |
| `sw.js` | Service worker. `CACHE` must be `winecellar-` + `APP_VERSION`; bump both, and add a `CHANGELOG.md` entry, on every change to the app |
| `vendor/supabase-2.117.1.js` | supabase-js (MIT), the same copy Field CRM uses, so the app needs no CDN |
| `supabase/migrations/` | The database, its security rules (RLS), invite codes, the keep-alive and the label photo bucket. Applied in order to the project |
| `supabase/functions/read-label/` | Reads a label photo with Claude (structured output). The Anthropic key is the Supabase secret `ANTHROPIC_API_KEY`, never in the repository |
| `supabase/tests/` | The security rules on a local Postgres (`bash supabase/tests/run_local.sh`) |
| `.github/workflows/` | `pages.yml` tests and publishes on each merge; `keepalive.yml` pings the database daily and keeps its own schedule switched on |
| `docs/SETUP.md` | Ben's one-off setup steps |
| `IDEAS.md` | Ideas not yet scheduled |

## How sign-in works

No passwords and no keys for the family. A phone signs in anonymously
(Supabase anonymous sign-ins must be on), then joins once with an 8-character
invite code an admin makes on the Family screen (`create_invite`,
`redeem_invite`). Every table refuses anyone whose phone hasn't joined
(`is_member()`). Everyone who has joined sees and edits every cellar; only
admins invite, rename and remove. On an iPhone the Home Screen app has its own
storage, separate from Safari's, so people join inside the installed app.

## Supabase

Project `wine-cellar` (ref `wmvhewdkgskhhmcdfeql`, Sydney). Every migration in `supabase/migrations/` is
applied to it; check the security advisors after each one.
It also holds Metal Hunter's Pro sign-up list (`public.pro_waitlist`, add-only
from that site; Ben, 17 Dec 2026), because the free plan allows two active
projects. Change that table only together with `benjaminkeithrose-svg/metal-hunter`. The first admin
was added by hand with SQL (not in a migration: the repository is public).

## Testing

```
node --test tests/*.test.mjs                                  # logic and versions
NODE_PATH=$(npm root -g) node tests/browser.mjs               # the app in Chromium as an iPhone, demo data
bash supabase/tests/run_local.sh                              # migrations and security rules, local Postgres
```

None of these touch the live database, Claude, or a phone. Say which ran.

## Hard rules

- No secrets in the repository or the app. It is public and served as is.
- Every browser storage name starts with `winecellar` (the address is shared with Ben's other apps).
- Never overwrite what someone typed with a reading; readings are estimates until typed over.

## Git

Work on a branch and open a pull request; never push to `main`. When a pull
request is ready, end with a tap-to-answer question asking whether to merge it,
"Merge it" first. Never force-push or rewrite history.
