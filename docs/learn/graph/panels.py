"""Draw stills from the public input rows and the two recorded engine cuts."""
import json
import subprocess
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
RECORDS = 'engine/tests/Sattle.Tests/fixtures/deploy-health/records/records.ndjson'
INK, DIM, LINE = '#e8eef4', '#aebbc7', '#43505c'
MINT, GOLD, PINK, GREEN, RED = '#83ead1', '#ffcf7c', '#f3a8d4', '#83dfa1', '#ff9b9e'


def evidence():
    records = (HERE.parents[2] / RECORDS).read_text().splitlines()
    rows = {p['key']: p['values'] for row in records if 'values' in (p := json.loads(row)['payload'])}
    script = (HERE.parent / 'foundry/gkql-example.js').read_text()
    result = subprocess.check_output(['node', '-e', script + '\nconsole.log(JSON.stringify(ShopGkqlExample))'])
    return rows, json.loads(result)


def text(x, y, value, size=22, color=INK, mono=False):
    font = 'DejaVu Sans Mono, monospace' if mono else 'DejaVu Sans, sans-serif'
    return f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" fill="{color}">{escape(str(value))}</text>'


def box(x, y, w, h, color=LINE):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="#202429" stroke="{color}" stroke-width="2"/>'


def arrow(x, y, tx, ty, color):
    return (f'<path d="M{x} {y} L{tx} {ty}" fill="none" stroke="{color}" stroke-width="4" '
            f'marker-end="url(#arrow-{color[1:]})"/>')


def pod(x, y, name, color=MINT, label_offset=44):
    return (f'<circle cx="{x}" cy="{y}" r="14" fill="#1b1d20" stroke="{color}" stroke-width="4"/>'
            + text(x-12, y+label_offset, name, 20, color, True))


def calls(scene, r, result):
    a, b = r['r6'], r['r7']
    top = GOLD if scene in (1, 2) else MINT
    left = (text(32, 102, 'Master graph  /  pods', 22) + arrow(66, 170, 282, 231, top)
            + arrow(66, 318, 282, 241, MINT) + pod(50, 166, a['srcInstance'], top, -24)
            + pod(50, 325, b['srcInstance']) + pod(303, 236, a['dstInstance'])
            + text(165, 172, 'r6', 22, top, True) + text(165, 309, 'r7', 22, MINT, True))
    right = box(482, 78, 450, 313)
    if scene == 0:
        right += text(506, 118, 'Flow records', 24)
        for i, (key, row) in enumerate([('r6', a), ('r7', b)]):
            y = 166 + i*111
            right += (text(506, y, f"{key}    {row['time'][11:19]} UTC", 20, GOLD, True)
                      + text(506, y+31, row['srcInstance'], 23, INK, True)
                      + text(506, y+58, '→  '+row['dstInstance'], 20, DIM, True))
    elif scene in (1, 2):
        right += text(506, 117, 'r6   /   FlowRow', 25, GOLD)
        for i, field in enumerate(['srcInstance', 'dstInstance', 'site', 'srcNamespace', 'dstNamespace', 'time', 'verdict']):
            val = a[field] if field != 'time' else a[field][11:19] + ' UTC'
            color = GOLD if (field == 'verdict') == (scene == 2) else DIM
            y = 161 + i*34
            right += text(506, y, field, 18, DIM, True) + text(675, y, val, 20, color, True)
    else:
        right += (text(506, 118, 'Projection  /  workloads', 24) + text(506, 155, 'X12 engine result · '+result['frames'][0]['time']+' UTC', 18, DIM)
                  + box(509, 215, 110, 64, MINT) + text(538, 256, 'web', 27, MINT, True)
                  + arrow(621, 246, 779, 246, MINT) + text(655, 224, 'Talks', 24, MINT)
                  + box(791, 215, 110, 64, MINT) + text(830, 256, 'db', 27, MINT, True)
                  + text(509, 334, '2 web pods', 22) + text(775, 334, '1 db pod', 22))
    return left+right


def readiness(scene, rows, result):
    body = ''
    for i, key in enumerate(('r5', 'r8')):
        x, frame, row = 32+i*452, result['frames'][i], rows[key]
        state = GREEN if i == 0 else RED
        body += box(x, 78, 432, 319) + text(x+20, 119, frame['time']+' UTC', 26, INK, True)
        if scene < 2:
            body += (text(x+20, 168, f"{key}   /   {row['name']}", 21, GOLD, True)
                     + text(x+20, 212, 'phase', 20, DIM) + text(x+150, 212, row['phase'], 23, INK, True)
                     + text(x+20, 248, 'ready', 20, DIM) + text(x+150, 248, str(row['ready']).lower(), 23, state, True))
            if scene == 0:
                body += (text(x+20, 310, 'Ready pods  /  engine result', 20, DIM)
                         + text(x+20, 358, f"db   {frame['counts']['db']}", 32, state, True)
                         + text(x+212, 358, f"web  {frame['counts']['web']}", 27, INK, True))
            else:
                body += (text(x+20, 310, 'Pod UID  /  site: '+row['site'], 20, DIM)
                         + text(x+20, 358, row['uid'], 25, PINK, True))
        else:
            body += (text(x+20, 157, 'Workload link  /  X12 engine result', 19, DIM)
                     + text(x+20, 221, 'web', 27, MINT, True) + arrow(x+85, 212, x+310, 212, state)
                     + text(x+164, 199, 'Talks', 21, state) + text(x+332, 221, 'db', 27, MINT, True)
                     + text(x+20, 270, frame['talks'], 32, state) + text(x+20, 312, 'Link ID', 19, DIM)
                     + text(x+20, 347, result['identities']['talks'], 21, PINK, True)
                     + text(x+20, 379, f"Flow records: r6, r7   ·   db ready: {frame['counts']['db']}", 18, DIM))
    return body


def panel(guide, index, title, rows, result):
    markers = ''.join(f'<marker id="arrow-{c[1:]}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 L10 5 L0 10 Z" fill="{c}"/></marker>' for c in (MINT, GOLD, GREEN, RED))
    draw = calls if guide == 'calls' else readiness
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">'
            + '<defs>'+markers+'</defs><rect width="960" height="540" fill="#1b1d20"/>'
            + text(32, 44, f'{index+1:02d}   /   {title}', 27) + text(650, 44, 'DEPLOY-HEALTH  /  FIXTURE', 18, DIM, True)
            + draw(index, rows, result) + '</svg>')
