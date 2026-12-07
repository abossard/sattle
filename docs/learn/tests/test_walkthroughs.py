"""Check the shipped dialogue and media references without generating voice or video."""
from html import unescape
import json
from pathlib import Path
import re
import runpy
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[3]
LEARN = ROOT/'docs/learn'
package = runpy.run_path(str(ROOT/'scripts/package-learn.py'))['package_walkthroughs']


def seconds(clock):
    h, m, s = clock.split(':')
    return 3600*int(h) + 60*int(m) + float(s)


class PublishedWalkthroughs(unittest.TestCase):
    def test_every_exchange_has_a_seek_stop_and_synchronous_captions(self):
        lesson = json.loads((LEARN/'graph/lesson.json').read_text())
        with tempfile.TemporaryDirectory() as tmp:
            package(Path(tmp), 'https://github.com/abossard/sattle/blob/main/')
            site = Path(tmp)/'docs/learn'
            flow = (site/'data-flow/index.html').read_text()
            self.assertIn('<title>Sattle data flow', flow)
            self.assertIn('id="record-to-tree"', flow)
            for key, page in [('calls', 'index.html'), ('ready', 'pg-shop.html')]:
                with self.subTest(page=page):
                    html = (site/page).read_text()
                    for tag, ext in [('video', 'mp4'), ('audio', 'm4a'), ('track', 'vtt')]:
                        src = re.search(rf'<{tag}\b[^>]+src="([^"]+)"', html)[1]
                        self.assertEqual(src, 'graph/'+key+('-opening' if tag == 'audio' else '')+'.'+ext)
                        self.assertGreater((site/src).stat().st_size, 0)
                    stops = [float(s) for s in re.findall(r'data-start="([\d.]+)"', html)]
                    self.assertEqual(stops[0], 0)
                    vtt = (site/f'graph/{key}.vtt').read_text().strip().split('\n\n')
                    self.assertEqual(vtt.pop(0), 'WEBVTT')
                    cues = []
                    prev = 0
                    for block in vtt:
                        time, caption = block.split('\n', 1)
                        start, end = map(seconds, time.split(' --> '))
                        self.assertGreaterEqual(start, prev)
                        self.assertGreater(end, start)
                        cues.append((start, end, caption))
                        prev = end
                    for i, (at, (title, question, answer)) in enumerate(zip(stops, lesson[key]['scenes'], strict=True)):
                        end = stops[i+1] if i+1 < len(stops) else float('inf')
                        words = [c for t, e, c in cues if at <= t < e <= end]
                        for role, line in [('Listener', question), ('Guide', answer)]:
                            self.assertIn(line, unescape(html))
                            self.assertEqual(' '.join(c.removeprefix(role+': ') for c in words if c.startswith(role+': ')), line)
                        self.assertIn('>'+title+'</button>', html)


if __name__ == '__main__':
    unittest.main()
