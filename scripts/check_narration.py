"""Compares a recording with the text it should read, because Gemini sometimes repeats a passage
or invents one. narrate.ts pipes in the audio (24 kHz 16-bit mono) and passes the text:

    python scripts/check_narration.py "the text" [--quotes-hindi] < take.pcm

Prints the passages that differ, and nothing for a good take. Runs on the CPU, for free. English
only: Whisper leaves out a Hindi sentence in an English text, so --quotes-hindi reports only what
was added. Needs: pip install faster-whisper==1.2.1
"""

import difflib
import re
import sys

LIMIT = 8  # words


def words(text):
    return re.findall(r"[a-z0-9]+", re.sub(r"['’]", "", text.lower()))


def differences(text, heard, quotes_hindi=False):
    """The passages where LIMIT or more words in a row were added, left out or replaced."""
    a, b = words(text), words(heard)
    blocks = []
    for tag, p, q, r, s in difflib.SequenceMatcher(None, a, b, False).get_opcodes():
        # One or two words in common inside a wrong passage ("of the") are chance, not a match.
        if tag == "equal" and (q - p > 2 or not blocks):
            blocks.append(None)
        elif blocks and blocks[-1]:
            blocks[-1][1], blocks[-1][3] = q, s
        elif tag != "equal":
            blocks.append([p, q, r, s])
    return [
        (" ".join(a[p:q]), " ".join(b[r:s]))
        for p, q, r, s in filter(None, blocks)
        if (s - r >= LIMIT or (q - p >= LIMIT and not quotes_hindi))
        # The same sounds in other words, such as "fastapi" and "fast api".
        and difflib.SequenceMatcher(None, "".join(a[p:q]), "".join(b[r:s]), False).ratio() < 0.6
    ]


def transcribe(audio, model):
    from faster_whisper import WhisperModel

    segments, _ = WhisperModel(model, device="cpu", compute_type="int8").transcribe(
        audio, language="en", beam_size=1, condition_on_previous_text=False, vad_filter=True
    )
    return " ".join(s.text for s in segments)


def main():
    import numpy as np

    pcm = np.frombuffer(sys.stdin.buffer.read(), np.int16).astype(np.float32) / 32768
    at = np.arange(0, len(pcm) - 1, 1.5)  # 24 kHz to the 16 kHz that Whisper expects
    audio = np.interp(at, np.arange(len(pcm)), pcm).astype(np.float32)
    # The small model mishears more, so the larger one must agree before a take is thrown away.
    for model in ("base.en", "small"):
        found = differences(sys.argv[1], transcribe(audio, model), "--quotes-hindi" in sys.argv)
        if not found:
            return
    for expected, heard in found:
        print(f"expected [{expected[:200]}], heard [{heard[:200]}]")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    main()
