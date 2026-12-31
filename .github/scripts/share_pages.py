"""Build one small "share page" per event, e.g. e/2000-12-09-Marist/index.html.

Facebook (and other link previews) never see the part of a link after "#", so every #/e/... link looks
like the home page to them. A share page carries the event's own preview (title, a short description,
the YouTube thumbnail or the school's default card share.png) and sends visitors on to #/e/<id>.

Reads the nightly backup copies (data/Events.csv, data/IndividualMatches.csv) of each school.
Run from the site folder: python .github/scripts/share_pages.py
"""
import csv, html, json, os, re, shutil, urllib.parse, urllib.request

SITE = 'https://nileswestwrestlingarchive.com/'
SCHOOLS = [('', 'Niles West'), ('east/', 'Niles East')]   # (folder, name as in school.js)
CACHE = os.path.join(os.path.dirname(__file__), 'share_thumbs.json')   # video id -> has a 1280x720 thumbnail
YT = re.compile(r'(?:v=|youtu\.be/|embed/|shorts/)([\w-]{11})')
ALIAS = {'NW Wrestler': 'Wrestler', 'NW_Score': 'Our_Score', 'NW_Place': 'Our_Place'}


def rows(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8', newline='') as f:
        r = csv.reader(f)
        head = [ALIAS.get(h.strip(), h.strip()) for h in next(r, [])]
        return [dict(zip(head, x)) for x in r]


def ordinal(p):
    try:
        n = int(p)
    except ValueError:
        return p
    s = 'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')
    return f'{n}{s}'


cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}


def thumb(vid):
    """Largest thumbnail YouTube has for the video (checked once per video, then remembered)."""
    if vid not in cache:
        try:
            req = urllib.request.Request(f'https://i.ytimg.com/vi/{vid}/maxresdefault.jpg', method='HEAD')
            cache[vid] = urllib.request.urlopen(req, timeout=10).status == 200
        except Exception:
            cache[vid] = False
    return (f'https://i.ytimg.com/vi/{vid}/maxresdefault.jpg', 1280, 720) if cache[vid] else \
           (f'https://i.ytimg.com/vi/{vid}/hqdefault.jpg', 480, 360)


def build(folder, school):
    base = SITE + folder
    events = rows(f'{folder}data/Events.csv')
    if not events:
        return 0
    bouts = {}
    for m in rows(f'{folder}data/IndividualMatches.csv'):
        if m.get('MatchType', '').strip() in ('', 'Match', 'Exhibition'):
            bouts.setdefault(m.get('Event_ID', '').strip(), []).append(m)
    out = f'{folder}e'
    shutil.rmtree(out, ignore_errors=True)   # rebuilt every night, so removed or renamed events drop out
    n = 0
    for e in events:
        eid = e.get('Event ID', '').strip()
        if not eid or '..' in eid:
            continue
        dual = e.get('Type', '').strip() == 'Dual' or bool(e.get('Opponent', '').strip() and not e.get('EventName', '').strip())
        opp, name = e.get('Opponent', '').strip(), e.get('EventName', '').strip()
        who = school + (' girls' if e.get('BoysOrGirls', '').strip().lower().startswith('g') else '')
        lvl = e.get('Level', '').strip()
        title = f"{e.get('Date', '').strip()} {who} vs {opp or 'Unknown'}" if dual else \
                f"{e.get('Date', '').strip()} {name or opp or 'Tournament'}"
        if lvl and lvl != 'Varsity':
            title += f' ({lvl})'
        desc = []
        res, us, them = e.get('Result', '').strip().upper(), e.get('Our_Score', '').strip(), e.get('Opp_Score', '').strip()
        sc = f' {us}-{them}' if us and them else ''
        if dual and res == 'W':
            desc.append(f'{who} won{sc}.')
        elif dual and res == 'L':
            desc.append(f"{opp} won{f' {them}-{us}' if sc else ''}." if opp else f'{who} lost{sc}.')
        elif dual and res == 'T':
            desc.append(f'Tied{sc}.')
        elif not dual and e.get('Our_Place', '').strip():
            t = e.get('Total Teams', '').strip()
            desc.append(f"{who} placed {ordinal(e['Our_Place'].strip())}{f' of {t} teams' if t else ''}"
                        f"{f' with {us} points' if us else ''}.")
        b = bouts.get(eid, [])
        vids = [YT.search(m.get('YouTubeLink', '')) for m in b]
        onv = sum(1 for v in vids if v)
        if b:
            desc.append(f"{len(b)} bout{'s' if len(b) != 1 else ''} on file" + (f', {onv} on video.' if onv else '.'))
        v = YT.search(e.get('Full Video URL', '')) or next((x for x in vids if x), None)
        img, w, h = thumb(v.group(1)) if v else (base + 'share.png', 1200, 630)
        path = '/'.join(urllib.parse.quote(p) for p in eid.split('/'))
        url, target = f'{base}e/{path}/', f'/{folder}#/e/{urllib.parse.quote(eid, safe="")}'
        a = lambda s: html.escape(s, quote=True)
        page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{a(title)} · {a(school)} Wrestling Archive</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{a(school)} Wrestling Archive">
<meta property="og:title" content="{a(title)}">
<meta property="og:description" content="{a(' '.join(desc) or 'Results on the ' + school + ' Wrestling Archive.')}">
<meta property="og:url" content="{a(url)}">
<meta property="og:image" content="{a(img)}">
<meta property="og:image:width" content="{w}">
<meta property="og:image:height" content="{h}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace({json.dumps(target)});</script>
</head>
<body>
<p><a href="{a(target)}">{a(title)}</a> on the {a(school)} Wrestling Archive.</p>
</body>
</html>
'''
        os.makedirs(f'{out}/{eid}', exist_ok=True)
        with open(f'{out}/{eid}/index.html', 'w', encoding='utf-8', newline='\n') as f:
            f.write(page)
        n += 1
    return n


if __name__ == '__main__':
    for folder, school in SCHOOLS:
        print(f'{school}: {build(folder, school)} share pages')
    json.dump(cache, open(CACHE, 'w'), indent=0, sort_keys=True)
