# SPDX-License-Identifier: GPL-3.0-only
from array import array
from math import exp, tau
from pathlib import Path
from random import Random
import sys
import wave


SAMPLE_RATE = 22_050
OUTPUT = Path(__file__).resolve().parent


def pulse(time: float, center: float, width: float) -> float:
    return exp(-0.5 * ((time - center) / width) ** 2)


def render(
    filename: str,
    duration: float,
    seed: int,
    motion: tuple[tuple[float, float, float], ...],
    grain: tuple[tuple[float, float, float], ...],
) -> None:
    random = Random(seed)
    samples = array("h")
    low = middle = high = 0.0
    low_alpha, middle_alpha, high_alpha = (
        1 - exp(-tau * cutoff / SAMPLE_RATE) for cutoff in (180, 1250, 5100)
    )

    for index in range(round(duration * SAMPLE_RATE)):
        time = index / SAMPLE_RATE
        noise = random.uniform(-1, 1)
        low += low_alpha * (noise - low)
        middle += middle_alpha * (noise - middle)
        high += high_alpha * (noise - high)
        broad_envelope = sum(height * pulse(time, center, width) for center, width, height in motion)
        detail_envelope = sum(height * pulse(time, center, width) for center, width, height in grain)
        fade = min(1.0, time / 0.008, (duration - time) / 0.022)
        sample = ((middle - low) * broad_envelope + (high - middle) * detail_envelope) * fade
        samples.append(round(max(-1, min(1, sample)) * 32767))

    if sys.byteorder == "big":
        samples.byteswap()
    with wave.open(str(OUTPUT / filename), "wb") as output:
        output.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
        output.writeframes(samples.tobytes())


if __name__ == "__main__":
    render(
        "paper-lift.wav",
        0.34,
        1413,
        ((0.072, 0.024, 0.11), (0.175, 0.052, 0.26), (0.259, 0.034, 0.12)),
        ((0.065, 0.007, 0.12), (0.129, 0.013, 0.20), (0.207, 0.018, 0.18), (0.253, 0.009, 0.09)),
    )
    render(
        "paper-laydown.wav",
        0.27,
        1729,
        ((0.083, 0.033, 0.13), (0.158, 0.013, 0.26), (0.194, 0.025, 0.08)),
        ((0.077, 0.013, 0.11), (0.143, 0.009, 0.14), (0.159, 0.005, 0.24), (0.183, 0.011, 0.08)),
    )
