"""Nightly backup of the archive's Google Sheets, plus data checks.

For each school it reads the list of published tabs, downloads every tab as CSV
into that school's data/ folder (the site's fallback copies), and writes
DATA_CHECKS.md with problems found in the data. Run by .github/workflows/backup.yml;
can also be run by hand:  python .github/scripts/backup_sheets.py [--force]

Safety: a tab is not overwritten if the download fails, isn't CSV, or has far
fewer rows than the copy already here (a Google hiccup or an accidental mass
delete). Those are listed at the top of the report and the run fails, so GitHub
sends an e-mail. --force writes them anyway (after a deliberate big delete).
Data problems (bad IDs, odd codes) are only reported; they don't fail the run.
"""
import csv, io, os, re, sys, time, urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = 'https://docs.google.com/spreadsheets/d/e/{}/'
SCHOOLS = [
    ('Niles West', 'data', '2PACX-1vRTqlhxpjjeElhIYzpsOYkWxeMhPKSQrFtePVH8u8Hrnc33_oaPri88wmf8CF5IyK6QqVTHfIR77hGE', 'W'),
    ('Niles East', 'east/data', '2PACX-1vQ2xi3mDWfjuu4BnBG_dT48gkW-n_3_qiJo2Cg7Gzkfh619HdgvCZXgDIoabopX6uSqfkRenU3FB5AQ', 'E'),
]
MAX_DROP = 0.10          # refuse a tab that lost more than 10% of its rows...
MIN_ROWS_GUARD = 20      # ...if it had at least this many
FORCE = '--force' in sys.argv

RESULT_TYPES = {'Fall', 'Dec', 'MD', 'TF', 'For', 'M FOR', 'Inj', 'DQ', 'OT', 'SV', 'RD', 'TB', 'UTB', 'Prev Dec', 'Bye', 'NC'}
OUTCOMES = {'W', 'L', 'T', 'D'}
MATCH_TYPES = {'Match', 'Exhibition', 'Misc', 'Awards'}
EXAMPLES = 12


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'archive-backup'})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read().decode('utf-8'), r.headers.get('Content-Type', '')
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def tabs(key):
    html, _ = get(PUB.format(key) + 'pubhtml')
    found = re.findall(r'items\.push\(\{name: "([^"]+)", pageUrl: "[^"]*", gid: "(\d+)"', html)
    if not found:
        raise RuntimeError('could not read the list of published tabs')
    return found


def rows_of(text):
    return [r for r in csv.reader(io.StringIO(text)) if any(c.strip() for c in r)]


def backup(school, folder, key):
    problems, done = [], {}
    for name, gid in tabs(key):
        if name.startswith('vw_'):      # formula views of another tab: nothing of their own to back up
            continue
        path = os.path.join(ROOT, folder, f'{name}.csv')
        try:
            text, ctype = get(PUB.format(key) + f'pub?gid={gid}&single=true&output=csv')
        except Exception as e:
            problems.append(f'{school} **{name}**: download failed ({e}); kept the old copy')
            continue
        if 'csv' not in ctype or text.lstrip().startswith('<'):
            problems.append(f'{school} **{name}**: Google sent something that is not CSV; kept the old copy')
            continue
        text = text.replace('\r\n', '\n')
        new = rows_of(text)
        if os.path.exists(path):
            old = rows_of(open(path, encoding='utf-8').read())
            if len(old) >= MIN_ROWS_GUARD and len(new) < len(old) * (1 - MAX_DROP) and not FORCE:
                problems.append(f'{school} **{name}**: {len(old) - 1} rows here but only {len(new) - 1} in the Sheet; '
                                'kept the old copy (run with --force if the rows were removed on purpose)')
                done[name] = old
                continue
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.write(text if text.endswith('\n') else text + '\n')
        done[name] = new
        time.sleep(1)
    return done, problems


# ---------- data checks ----------

def table(rows):
    """header list + list of (sheet row number, dict)"""
    if not rows:
        return [], []
    head = [h.strip() for h in rows[0]]
    return head, [(i + 2, {h: (r[j].strip() if j < len(r) else '') for j, h in enumerate(head)}) for i, r in enumerate(rows[1:])]


def col(head, *names):
    for n in names:
        if n in head:
            return n
    return None


def checks(school, folder, letter, t):
    out = defaultdict(list)   # check title -> example lines
    head, roster = table(t.get('Roster', []))
    ids = {}
    idcol = col(head, 'Wrestler_ID')
    namecol = col(head, 'Wrestler Name')
    seen = Counter(r[idcol] for _, r in roster if idcol and r[idcol])
    for n, r in roster:
        wid = r.get(idcol, '') if idcol else ''
        if not wid:
            continue
        if seen[wid] > 1:
            out['Roster: Wrestler_ID used more than once'].append(f'row {n}: {wid} {r[namecol]}')
        m = re.fullmatch(letter + r'(\d+)', wid)
        if not m:
            out['Roster: Wrestler_ID in the wrong form'].append(f'row {n}: "{wid}"')
        elif int(m.group(1)) + 1 != n:
            out['Roster: Wrestler_ID not on row (ID number + 1)'].append(f'row {n}: {wid} {r[namecol]}')
        ids[wid] = f"{r[namecol]} ({r.get('ClassOf', '')})"

    # every tab: Wrestler_ID must be on the Roster, and the name next to it should be his
    # Roster name or one of his former names (data/former_names.csv); a blank class year is fine
    base = lambda k: re.sub(r'\s*\(\d{0,4}\)\s*$', '', k).strip().lower()
    year = lambda k: (re.search(r'\((\d{4})\)\s*$', k) or [None, ''])[1]
    former = defaultdict(set)
    fpath = os.path.join(ROOT, folder, 'former_names.csv')
    if os.path.exists(fpath):
        for r in rows_of(open(fpath, encoding='utf-8').read())[1:]:
            if len(r) > 1:
                former[r[0].strip()].add(base(r[1]))
    def same(name, wid):
        if base(name) not in {base(ids[wid])} | former[wid]:
            return False
        return not year(name) or year(name) == year(ids[wid]) or base(name) in former[wid]
    for tab, rows in t.items():
        if tab in ('Roster',) or tab.startswith('vw_') or tab == 'MatchStats':
            continue
        h, body = table(rows)
        ic = col(h, 'Wrestler_ID')
        nc = col(h, 'Wrestler', 'NW Wrestler', 'Name')
        if not ic:
            continue
        for n, r in body:
            wid = r[ic]
            if not wid:
                continue
            if wid not in ids:
                out[f'{tab}: Wrestler_ID not on the Roster'].append(f'row {n}: {wid} {r.get(nc, "") if nc else ""}')
            elif nc and r[nc] and not same(r[nc], wid) and tab != 'People_Notes':
                out[f'{tab}: name differs from the Roster'].append(f'row {n}: "{r[nc]}" but {wid} is "{ids[wid]}"')

    eh, events = table(t.get('Events', []))
    ec = col(eh, 'Event ID', 'Event_ID')
    ev = Counter(r[ec] for _, r in events if ec and r[ec])
    for e, k in ev.items():
        if k > 1:
            out['Events: Event ID used more than once'].append(f'{e} ({k} rows)')

    mh, matches = table(t.get('IndividualMatches', []))
    mids = Counter()
    for n, r in matches:
        mid = r.get('Match_ID', '')
        if not re.fullmatch(r'\d+', mid):
            out['IndividualMatches: Match_ID missing or not a number'].append(f'row {n}: "{mid}"')
        else:
            mids[mid] += 1
        if r.get('Event_ID') and r['Event_ID'] not in ev:
            out['IndividualMatches: Event_ID not in Events'].append(f'row {n}: Match {mid} {r["Event_ID"]}')
        if r.get('Outcome') and r['Outcome'] not in OUTCOMES:
            out['IndividualMatches: unexpected Outcome'].append(f'row {n}: Match {mid} "{r["Outcome"]}"')
        if r.get('ResultType') and r['ResultType'] not in RESULT_TYPES:
            out['IndividualMatches: unexpected ResultType'].append(f'row {n}: Match {mid} "{r["ResultType"]}"')
        if r.get('MatchType') and r['MatchType'] not in MATCH_TYPES:
            out['IndividualMatches: unexpected MatchType'].append(f'row {n}: Match {mid} "{r["MatchType"]}"')
        tm = r.get('Time', '')
        if tm and (re.fullmatch(r'\d+:\d\d:\d\d', tm) or re.search(r'[AP]M', tm)):
            out['IndividualMatches: Time turned into a clock time (write it as \'2:30)'].append(f'row {n}: Match {mid} "{tm}"')
    for m, k in mids.items():
        if k > 1:
            out['IndividualMatches: Match_ID used more than once'].append(f'Match {m} ({k} rows)')

    sh, scoring = table(t.get('Match_Scoring', []))
    for n, r in scoring:
        if r.get('Match_ID') and r['Match_ID'] not in mids:
            out['Match_Scoring: Match_ID not in IndividualMatches'].append(f'row {n}: Match {r["Match_ID"]}')

    # Photos tab: every image file must be in the site's photos folder (school folder = parent of its data folder)
    ph, photos = table(t.get('Photos', []))
    site = os.path.dirname(os.path.join(ROOT, folder))
    for n, r in photos:
        for c in ('Photo', 'From Photo'):
            f = r.get(c, '')
            if f and not re.match(r'https?://', f) and not os.path.exists(os.path.join(site, f.split('?')[0])):
                out['Photos: image file not in the site'].append(f'row {n}: {c} {f}')
        if r.get('Type') not in ('Profile', 'Coach', 'Gallery'):
            out['Photos: unexpected Type'].append(f'row {n}: "{r.get("Type", "")}"')
        elif r['Type'] == 'Profile' and not r.get('Wrestler_ID'):
            out['Photos: profile photo with no Wrestler_ID'].append(f'row {n}: {r.get("Name", "")}')
        elif r['Type'] == 'Gallery' and not re.fullmatch(r'\d{4}-\d{2}', r.get('Season', '')):
            out['Photos: gallery photo with a bad Season'].append(f'row {n}: "{r.get("Season", "")}"')
    shown = Counter(r['Wrestler_ID'] for _, r in photos if r.get('Type') == 'Profile' and r.get('Wrestler_ID') and r.get('Order', '1') in ('', '1'))
    for i, k in shown.items():
        if k > 1:
            out['Photos: more than one Order 1 profile photo'].append(f'{i} ({k} rows)')

    # Team_Photo_Names: coach links must be real coaches, seasons well formed
    _, ss = table(t.get('Season_Summaries', []))
    _, ac = table(t.get('Assistant_Coaches', []))
    coaches = {r.get('Head Coach', '') for _, r in ss} | {r.get('Coach', '') for _, r in ac} | \
              {x.strip() for _, r in ss for x in r.get('Assistant Coaches', '').split(',')}
    _, tpn = table(t.get('Team_Photo_Names', []))
    for n, r in tpn:
        if r.get('Coach') and r['Coach'] not in coaches:
            out['Team_Photo_Names: Coach is not a coach in Season_Summaries or Assistant_Coaches'].append(f'row {n}: {r["Coach"]}')
        if not re.fullmatch(r'\d{4}-\d{2}', r.get('Season', '')):
            out['Team_Photo_Names: bad Season'].append(f'row {n}: "{r.get("Season", "")}"')

    for tab in ('Placements', 'Team_Scores', 'Quick_Pins'):
        h, body = table(t.get(tab, []))
        c = col(h, 'Event ID', 'Event_ID')
        if not c:
            continue
        for n, r in body:
            if r[c] and r[c] not in ev:
                out[f'{tab}: Event ID not in Events'].append(f'row {n}: {r[c]}')
    return out


def main():
    now = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    all_problems, sections = [], []
    for school, folder, key, letter in SCHOOLS:
        try:
            t, problems = backup(school, folder, key)
        except Exception as e:
            all_problems.append(f'{school}: backup failed ({e})')
            continue
        all_problems += problems
        found = checks(school, folder, letter, t)
        sizes = ', '.join(f'{k} {len(v) - 1:,}' for k, v in sorted(t.items()) if v)
        lines = [f'## {school}', '', f'Tabs backed up ({len(t)}), rows: {sizes}.', '']
        if not found:
            lines.append('No data problems found.')
        else:
            lines += ['| Check | Count |', '|---|---:|'] + [f'| {k} | {len(v)} |' for k, v in sorted(found.items())] + ['']
            for k, v in sorted(found.items()):
                lines.append(f'<details><summary>{k} ({len(v)})</summary>\n')
                lines += [f'- {x}' for x in v[:EXAMPLES]]
                if len(v) > EXAMPLES:
                    lines.append(f'- ... and {len(v) - EXAMPLES} more')
                lines.append('\n</details>\n')
        sections.append('\n'.join(lines))
    head = ['# Data checks', '',
            'Written by the nightly Sheet backup (`.github/workflows/backup.yml`). '
            'Row numbers are Google Sheet rows. The CSV copies in `data/` and `east/data/` are the backup; '
            'git history keeps every night\'s version.', '', f'Last run: {now}', '']
    if all_problems:
        head += ['## ⚠️ Backup problems', ''] + [f'- {p}' for p in all_problems] + ['']
    report = '\n'.join(head + sections) + '\n'
    # the timestamp alone shouldn't make a commit every night: keep the old file if only it changed
    path = os.path.join(ROOT, 'DATA_CHECKS.md')
    strip = lambda s: re.sub(r'Last run: .*', '', s)
    if not (os.path.exists(path) and strip(open(path, encoding='utf-8').read()) == strip(report)):
        open(path, 'w', encoding='utf-8', newline='').write(report)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8').write(report)
    print(report)
    sys.exit(1 if all_problems else 0)


if __name__ == '__main__':
    main()
