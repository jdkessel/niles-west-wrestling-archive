# Niles West Wrestling Archive

A mobile-first website that reads the published Google Sheet live.
Edit the Sheet → refresh the site → changes appear (Google can take ~5 minutes to republish).

## Files
- `index.html` – page shell (header, phone tab bar)
- `style.css` – look & feel. Team colors are the `--navy` / `--gold` lines at the top.
- `school.js` – this school's settings (name, Sheet link + tab IDs, email, links) and content (profile/season/coach photos, team-photo captions, award text). Loaded before app.js.
- `app.js` – loads the Sheet tabs, joins them, draws every page. Same code for any school.
- `data/*.csv` – backup snapshot used only if Google can't be reached.

## Tabs the site uses
Events, IndividualMatches, Season_Stats, Season_Summaries, Accolades, Roster.
(`vw_IndividualMatches` and `MatchStats` aren't needed — the site joins IndividualMatches to Events itself.)

Wrestlers are linked across tabs by the exact text `Name (ClassOf)`, e.g. `Breandan Holmes (1998)`.
A typo in that text creates a separate wrestler page, so a Data validation dropdown that
pulls from Roster's "Search Name" column is the best way to prevent that.

## Put it online free (GitHub Pages)
1. Create a free account at github.com → New repository (public) → e.g. `nileswest-wrestling`.
2. "Add file → Upload files" → drag in everything in this folder (including `data/`).
3. Settings → Pages → Source: "Deploy from a branch", Branch: `main`, folder `/ (root)` → Save.
4. After a minute the site is at `https://<your-username>.github.io/nileswest-wrestling/`.
5. Optional: buy a domain and add it under Settings → Pages → Custom domain.

## Preview on your own computer
In this folder run `python -m http.server 8765`, then open http://localhost:8765
(Opening index.html by double-clicking won't work — browsers block loading data from a file.)

## After changing app.js, school.js or style.css
Bump the `?v=` number on the links in `index.html` (e.g. `?v=3` → `?v=4`) so phones load the new version instead of a cached copy.
(Changes to the Google Sheet don't need this.)

## Domain & keeping the site alive (for whoever maintains this next)

- **Address:** https://nileswestwrestlingarchive.com (the old https://jdkessel.github.io/niles-west-wrestling-archive/ forwards there automatically).
- **Domain registrar:** Porkbun, account under the archive Gmail (NWWrestlingArchive). Bought 2026-12-04; **auto-renew is ON** (~$12/year). Expires 2027-12-04 unless renewed.
- **Hosting:** free on GitHub Pages from this repo (`main` branch, root). The `CNAME` file holds the domain name.
- **DNS at Porkbun:** four `A` records for the root domain → 185.199.108.153, .109.153, .110.153, .111.153 (GitHub Pages); `CNAME www` → jdkessel.github.io; MX/TXT records are Porkbun's free email forwarding.
- **Data:** everything lives in the Google Sheet "Niles West Wrestling Archive" (owned by the archive Gmail). The site reads its published CSVs live; snapshot copies are in `data/`.

**If the domain is ever lost or stops renewing:** delete the `CNAME` file in this repo (and clear the custom domain in the repo's Settings → Pages). The site will come back at the github.io address within minutes.

**To hand the archive to someone new:** give them access to the archive Gmail (which owns the Sheet and the Porkbun account), and add them as a collaborator on this GitHub repo — or transfer the repo to them.
