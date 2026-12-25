"""Rebuild the soundtrack from the two supplied recordings. Requires FFmpeg, NumPy and SciPy."""
import argparse
from pathlib import Path
import subprocess

import numpy as np
from scipy import signal
from scipy.ndimage import gaussian_filter


RATE = 44100
FIRST_FRAME = 7.28
JOIN = 31.18


def decode(path):
    pcm = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(path), '-map', '0:a:0',
        '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'
    ])
    return np.frombuffer(pcm, '<f4').reshape(-1, 2)


def restore(recording):
    # The transfer has a steady low rumble and narrow lines at 129 and 258 Hz.
    # Filtering in both directions keeps the original waveform timing.
    audio = recording[round(30.87 * RATE):]
    filters = [signal.butter(3, 54, 'highpass', fs=RATE, output='sos')]
    for hz, width in [(129, 3.2), (258, 3.8)]:
        filters.append(signal.tf2sos(*signal.iirnotch(hz, hz / width, fs=RATE)))
    clean = signal.sosfiltfilt(np.vstack(filters), audio, axis=0).astype(np.float32)

    # Estimate the noise spectrum from the lead-in before "Thomas". Link the
    # channels and smooth the mask in time and frequency to avoid watery tails.
    window = dict(fs=RATE, nperseg=2048, noverlap=1536)
    _, times, spectrum = signal.stft(clean.T, **window)
    power = np.mean(np.abs(spectrum) ** 2, axis=0)
    floor = power[:, (times > 0.08) & (times < 0.85)].mean(axis=1, keepdims=True)
    ratio = power / np.maximum(floor, 1e-15)
    presence = gaussian_filter(np.minimum(ratio, 80), (1.3, 1.15))
    gain = 0.19 + 0.81 * (1 - 1 / (1 + (presence / 4.2) ** 2))
    spectrum *= gaussian_filter(gain, (1.0, 0.85))
    _, result = signal.istft(spectrum, **window)
    return result.T[:len(audio)][round(JOIN * RATE) - round(30.87 * RATE):]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('opening', type=Path)
    parser.add_argument('narration', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    if args.output.resolve() in (args.opening.resolve(), args.narration.resolve()):
        parser.error('Choose an output separate from both source recordings.')
    theme = decode(args.opening)
    original = decode(args.narration)
    result = np.empty_like(original)
    split = round(JOIN * RATE)
    intro = theme[round(FIRST_FRAME * RATE):][:split]
    # The preceding ident rings out over the first second of the picture.
    # Come in just before the first whistle. The music ends in digital silence.
    if len(intro) != split or np.max(np.abs(intro[-RATE // 2:])) > 0.001:
        parser.error('Expected the supplied 38.94-second opening with a silent tail.')
    result[:split] = intro
    result[:round(0.90 * RATE)] = 0
    ramp = round(0.08 * RATE)
    result[round(0.90 * RATE):round(0.90 * RATE) + ramp] *= np.linspace(0, 1, ramp)[:, None]
    result[split:] = restore(original)
    result[split:split + ramp] *= np.linspace(0, 1, ramp)[:, None]
    if np.max(np.abs(result)) >= 1:
        raise ValueError('Insufficient headroom')
    subprocess.run([
        'ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2',
        '-i', '-', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', str(args.output)
    ], input=result.tobytes(), check=True)


if __name__ == '__main__':
    main()
