"""Record two voices. Use their sample clock for captions, stills and review stops."""
import argparse
from html import escape
import json
from pathlib import Path
import subprocess
import sys
from string import Template
import tempfile
import wave

from panels import HERE, RECORDS, evidence, panel

sys.path.insert(0, str(HERE.parent / 'film'))
from build import PRONUNCIATIONS, RATE, clock, narrate

PAGES = {'calls': 'index.html', 'ready': 'pg-shop.html'}
INTRO = {
    'calls': '[Level 3] Two web pods sent traffic to one database pod. The flow records do not show whether the database answered.',
    'ready': '[Level 3] At 10:03 the database pod still runs. It is no longer ready. Neither state tells you whether a request succeeded.',
}


def write_page(key, lesson, starts):
    stops, transcript = [], []
    for at, (title, listener, guide) in zip(starts, lesson[key]['scenes'], strict=True):
        stops.append(f'<button type="button" class="pick" data-start="{at:.3f}">{escape(title)}</button>')
        transcript.append(f'<h2>{clock(at)[3:8]} · {escape(title)}</h2>\n'
                          f'<p><strong>Listener:</strong> {escape(listener)}</p>\n'
                          f'<p><strong>Guide:</strong> {escape(guide)}</p>')
    other = 'ready' if key == 'calls' else 'calls'
    page = Template((HERE/'page.template.html').read_text()).substitute(
        guide=key, title=escape(lesson[key]['title']), number='01' if key == 'calls' else '02',
        current_calls=' aria-current="page"' if key == 'calls' else '',
        current_ready=' aria-current="page"' if key == 'ready' else '',
        intro=INTRO[key], records=RECORDS, other_page=PAGES[other], other_title=escape(lesson[other]['title']),
        stops='\n      '.join(stops), transcript='\n      '.join(transcript))
    (HERE.parent/PAGES[key]).write_text(page)


def ffmpeg(*args):
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', *args], check=True)


def record(key, lesson, narrator, rows, result, temp):
    audio, captions, stills, starts = bytearray(), ['WEBVTT\n'], [], []
    scenes = lesson[key]['scenes']
    for i, (title, question, answer) in enumerate(scenes):
        print(f'{key}: {title}', flush=True)
        start = len(audio)/(2*RATE)
        starts.append(start)
        svg = panel(key, i, title, rows, result)
        image = temp / f'{i}.png'
        subprocess.run(['rsvg-convert', '-o', image], input=svg.encode(), check=True)
        if i == 0:
            (HERE/f'{key}.png').write_bytes(image.read_bytes())
        for role, voice, line in [('Listener', 'am_michael', question), ('Guide', 'af_heart', answer)]:
            audio.extend(bytes(2 * round(.18*RATE)))
            at = len(audio)/(2*RATE)
            pcm, cues = narrate(narrator, narrator.get_voice_style(voice), line, 1.08)
            audio.extend(pcm)
            for first, last, phrase in cues:
                captions.append(f'{clock(at+first/RATE)} --> {clock(at+last/RATE)}\n{role}: {phrase}\n')
        # ffconcat reads PNGs on a 25 Hz clock. Align each hold to a frame.
        frame = 2*RATE//25
        audio.extend(bytes(round(.36*RATE)*2))
        audio.extend(bytes(-len(audio) % frame))
        stills.extend([f"file '{image.name}'", f'duration {len(audio)/(2*RATE)-start:.3f}'])
    (temp/'stills').write_text('\n'.join(stills+[f"file '{image.name}'"])+'\n')
    with wave.open(str(temp/'voice.wav'), 'wb') as wav:
        wav.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        wav.writeframes(audio)
    vtt = HERE/f'{key}.vtt'
    vtt.write_text('\n'.join(captions))
    ffmpeg('-f', 'concat', '-i', temp/'stills', '-i', temp/'voice.wav', '-i', vtt,
           '-map', '0:v', '-map', '1:a', '-map', '2:s', '-fps_mode', 'vfr', '-c:v', 'libx264',
           '-g', '1', '-threads', '1', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k',
           '-c:s', 'mov_text', '-metadata:s:s:0', 'language=eng', '-movflags', '+faststart', HERE/f'{key}.mp4')
    ffmpeg('-i', HERE/f'{key}.mp4', '-t', str(starts[1]), '-map', '0:a', '-c:a', 'copy', HERE/f'{key}-opening.m4a')
    write_page(key, lesson, starts)


def main():
    from kokoro_onnx import Kokoro
    import onnxruntime as rt

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--narrator', type=Path, default=HERE.parent/'film/.narrator')
    args = parser.parse_args()
    options = rt.SessionOptions()
    options.intra_op_num_threads = 2
    session = rt.InferenceSession(str(args.narrator/'kokoro-v1.0.onnx'), options, providers=['CPUExecutionProvider'])
    narrator = Kokoro.from_session(session, str(args.narrator/'voices-v1.0.bin'))
    PRONUNCIATIONS.update({'10:03': 'ten oh three', 'r5': 'R five', 'r6': 'R six', 'r7': 'R seven',
                           'r8': 'R eight', 'db': 'D B', 'UID': 'U I D'})
    rows, result = evidence()
    lesson = json.loads((HERE/'lesson.json').read_text())
    with tempfile.TemporaryDirectory() as scratch:
        for key in PAGES:
            record(key, lesson, narrator, rows, result, Path(scratch))


if __name__ == '__main__':
    main()
