#!/usr/bin/env python3
"""The rest's two tones (K-1371, ADR-170 #2; K-1449, ADR-243 Ek 1): made here, so they are ours and reproducible.

The first ones (0.18 s and 0.5 s, peak -10 dBFS) were lost under music in earbuds (the founder, build 28). These are longer and
near full scale, in the band the ear picks out of music (1-2 kHz), with soft edges so they do not click:
  rest_soon.wav  two short beeps, 1319 Hz (E6), 0.16 s each, 0.12 s apart          about 0.45 s
  rest_end.wav   three rising notes, 1047 / 1319 / 1568 Hz (C6 E6 G6), 0.22 s each  about 0.85 s
Mono, 16-bit PCM, 44.1 kHz: a format iOS plays as a notification sound (under 30 s) and expo-audio plays in the app.
Usage: python3 tools/rest_tones.py apps/mobile/assets/sounds
"""
import math
import struct
import sys
import wave
from pathlib import Path

RATE = 44100
PEAK = 0.89  # about -1 dBFS


def note(freq, seconds, fade=0.012):
    n = int(RATE * seconds)
    edge = int(RATE * fade)
    out = []
    for i in range(n):
        env = min(1.0, i / edge, (n - 1 - i) / edge)
        # A touch of the second harmonic makes it a bell, not a pure sine (easier to hear over music).
        s = math.sin(2 * math.pi * freq * i / RATE) + 0.25 * math.sin(4 * math.pi * freq * i / RATE)
        out.append(PEAK * env * s / 1.25)
    return out


def silence(seconds):
    return [0.0] * int(RATE * seconds)


def write(path, samples):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1.0, min(1.0, s)) * 32767)) for s in samples))


def main(out):
    out = Path(out)
    write(out / "rest_soon.wav", note(1319, 0.16) + silence(0.12) + note(1319, 0.16))
    write(out / "rest_end.wav", note(1047, 0.22) + silence(0.04) + note(1319, 0.22) + silence(0.04) + note(1568, 0.30))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "apps/mobile/assets/sounds")
