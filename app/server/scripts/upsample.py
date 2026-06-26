#!/usr/bin/env python3
"""Audio upsampling script. Outputs a JSON summary to stdout."""
import argparse
import json
import os
import sys

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument('--input', required=True)
    p.add_argument('--output', required=True)
    p.add_argument('--sample-rate', type=int, default=44100)
    p.add_argument('--method', default='kaiser_best',
                   choices=['sinc', 'kaiser_best', 'kaiser_fast', 'soxr_hq', 'soxr_vhq'])
    p.add_argument('--format', default='wav', choices=['wav', 'flac', 'mp3'])
    p.add_argument('--normalize', action='store_true')
    return p.parse_args()


def resample_resampy(audio, orig_sr, target_sr, method):
    import resampy
    quality_map = {
        'sinc': 'sinc_window',
        'kaiser_best': 'kaiser_best',
        'kaiser_fast': 'kaiser_fast',
        'soxr_hq': 'kaiser_best',
        'soxr_vhq': 'kaiser_best',
    }
    return resampy.resample(audio, orig_sr, target_sr, filter=quality_map.get(method, 'kaiser_best'))


def resample_soxr(audio, orig_sr, target_sr, method):
    import soxr
    quality_map = {
        'soxr_hq': 'HQ',
        'soxr_vhq': 'VHQ',
        'sinc': 'MQ',
        'kaiser_best': 'HQ',
        'kaiser_fast': 'MQ',
    }
    q = quality_map.get(method, 'HQ')
    import numpy as np
    if audio.ndim == 1:
        return soxr.resample(audio, orig_sr, target_sr, quality=q)
    # Multi-channel: process each channel
    channels = [soxr.resample(audio[i], orig_sr, target_sr, quality=q) for i in range(audio.shape[0])]
    return np.stack(channels)


def resample_scipy(audio, orig_sr, target_sr):
    from scipy.signal import resample_poly
    from math import gcd
    import numpy as np
    g = gcd(target_sr, orig_sr)
    up, down = target_sr // g, orig_sr // g
    if audio.ndim == 1:
        return resample_poly(audio, up, down)
    return np.stack([resample_poly(audio[i], up, down) for i in range(audio.shape[0])])


def do_resample(audio, orig_sr, target_sr, method):
    """Try preferred backends in order, fall back gracefully."""
    if orig_sr == target_sr:
        return audio

    # Try soxr first for soxr methods
    if method in ('soxr_hq', 'soxr_vhq'):
        try:
            return resample_soxr(audio, orig_sr, target_sr, method)
        except ImportError:
            pass

    # Try resampy
    try:
        return resample_resampy(audio, orig_sr, target_sr, method)
    except ImportError:
        pass

    # Try soxr with HQ as fallback
    try:
        return resample_soxr(audio, orig_sr, target_sr, 'soxr_hq')
    except ImportError:
        pass

    # Final fallback: scipy
    print('[upsample] Using scipy fallback resampler', file=sys.stderr)
    return resample_scipy(audio, orig_sr, target_sr)


def normalize_audio(audio):
    import numpy as np
    peak = np.max(np.abs(audio))
    if peak > 0:
        audio = audio / peak * 0.9
    return audio


def save_audio(audio, sample_rate, output_path, fmt):
    import numpy as np

    # soundfile handles wav and flac natively
    if fmt in ('wav', 'flac'):
        import soundfile as sf
        # soundfile expects (samples, channels) or (samples,)
        if audio.ndim == 2:
            out = audio.T  # (channels, samples) -> (samples, channels)
        else:
            out = audio
        # Clip to valid range
        out = np.clip(out, -1.0, 1.0)
        sf_fmt = 'WAV' if fmt == 'wav' else 'FLAC'
        sf.write(output_path, out, sample_rate, format=sf_fmt, subtype='PCM_16')
        return

    # MP3: encode via pydub/ffmpeg
    if fmt == 'mp3':
        try:
            from pydub import AudioSegment
            import numpy as np
            # Convert float32 [-1,1] to int16
            pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype(np.int16)
            if pcm.ndim == 1:
                seg = AudioSegment(pcm.tobytes(), frame_rate=sample_rate, sample_width=2, channels=1)
            else:
                # interleave channels
                interleaved = pcm.T.flatten()
                seg = AudioSegment(interleaved.tobytes(), frame_rate=sample_rate,
                                   sample_width=2, channels=pcm.shape[0])
            seg.export(output_path, format='mp3', bitrate='320k')
            return
        except ImportError:
            pass

        # Fallback: save as wav if mp3 encode fails
        wav_path = output_path.replace('.mp3', '.wav')
        save_audio(audio, sample_rate, wav_path, 'wav')
        os.rename(wav_path, output_path)


def main():
    args = parse_args()

    try:
        import soundfile as sf
    except ImportError:
        print(json.dumps({'error': 'soundfile not installed. Run: pip install soundfile'}))
        sys.exit(1)

    import numpy as np

    # Load input
    audio, orig_sr = sf.read(args.input, dtype='float32', always_2d=False)
    # soundfile returns (samples,) or (samples, channels); normalize to (channels, samples)
    if audio.ndim == 2:
        audio = audio.T  # (samples, channels) -> (channels, samples)

    # Resample
    resampled = do_resample(audio, orig_sr, args.sample_rate, args.method)

    # Normalize
    if args.normalize:
        resampled = normalize_audio(resampled)

    # Save
    save_audio(resampled, args.sample_rate, args.output, args.format)

    file_size = os.path.getsize(args.output)
    n_samples = resampled.shape[-1] if resampled.ndim > 1 else len(resampled)
    duration = n_samples / args.sample_rate

    result = {
        'input_sample_rate': orig_sr,
        'output_sample_rate': args.sample_rate,
        'duration_seconds': round(duration, 3),
        'file_size_bytes': file_size,
    }
    print(json.dumps(result))


if __name__ == '__main__':
    main()
