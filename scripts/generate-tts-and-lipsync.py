"""
StoryRig Studio — Voiceover-First TTS, Whisper Word Timing & Audio Mixer
Synthesizes scene voiceovers with Edge TTS (default) or Gemini TTS (optional fallback),
extracts exact word-level timestamps using OpenAI Whisper (word_timestamps=True),
writes the authoritative frame-quantized timeline.json shared with render-scene.mjs,
and mixes the exact-length master track (voice + ducked music + SFX).
"""

import array
import asyncio
import base64
import json
import math
import os
import re
import subprocess
import sys
import urllib.request
import wave
from pathlib import Path

SCENE_TAIL_GAP_SEC = 0.20
TARGET_SAMPLE_RATE = 24000


def fnv1a_32(text: str) -> str:
    h = 2166136261
    for ch in text:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h:08x}"


def compute_audio_hash(scene: dict, chars_by_id: dict, engine: str) -> str:
    speaker = chars_by_id.get(scene.get("speakerCharacterId"), {})
    voice_key = (
        speaker.get("edgeVoiceId", "en-US-AriaNeural")
        if engine == "edge"
        else speaker.get("voiceName", "Kore")
    )
    payload = json.dumps(
        {
            "narrationText": scene.get("narrationText", ""),
            "engine": engine,
            "voice": voice_key,
            "voiceStyle": scene.get("voiceStyle", ""),
        },
        separators=(",", ":"),
    )
    return fnv1a_32(payload)


def read_wav_mono_f32(wav_path: Path, target_sr: int = TARGET_SAMPLE_RATE):
    with wave.open(str(wav_path), "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())

    if sampwidth == 2:
        arr = array.array("h")
        arr.frombytes(raw)
        samples = [v / 32768.0 for v in arr]
    elif sampwidth == 1:
        samples = [(b - 128) / 128.0 for b in raw]
    else:
        raise RuntimeError(f"Unsupported WAV sample width {sampwidth} in {wav_path}")

    if channels > 1:
        samples = [
            sum(samples[i : i + channels]) / float(len(samples[i : i + channels]))
            for i in range(0, len(samples), channels)
        ]

    if sr != target_sr and len(samples) > 1:
        new_len = max(1, int(round(len(samples) * target_sr / sr)))
        max_idx = len(samples) - 1
        out = []
        for i in range(new_len):
            pos = (i * max_idx) / max(1, new_len - 1)
            lo = int(math.floor(pos))
            hi = min(max_idx, lo + 1)
            frac = pos - lo
            out.append(samples[lo] * (1.0 - frac) + samples[hi] * frac)
        samples = out

    return samples, target_sr


def write_wav_mono_pcm16(wav_path: Path, samples: list[float], sr: int = TARGET_SAMPLE_RATE):
    pcm = array.array(
        "h",
        [max(-32768, min(32767, int(round(s * 32767.0)))) for s in samples],
    )
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def estimate_word_timestamps(text: str, duration_sec: float) -> list[dict]:
    words = [w for w in text.strip().split() if w]
    if not words:
        return []
    weights = []
    for w in words:
        letters = len(re.sub(r"[^a-zA-Z0-9]", "", w))
        pause = 2.6 if re.search(r"[.!?]$", w) else (1.3 if re.search(r"[,;:—-]$", w) else 0.0)
        weights.append(max(1.6, letters + 1.1 + pause))
    total_w = sum(weights) or 1.0
    span = max(0.35, duration_sec - 0.14)
    cursor = 0.06
    out = []
    for w, wt in zip(words, weights):
        seg = (wt / total_w) * span
        out.append({"word": w, "startSec": round(cursor, 3), "endSec": round(cursor + seg, 3)})
        cursor += seg
    return out


_WHISPER_MODEL = None


def align_words_with_whisper(wav_path: Path, text: str, duration_sec: float, model_name: str) -> list[dict]:
    global _WHISPER_MODEL
    try:
        import whisper  # type: ignore

        if _WHISPER_MODEL is None:
            print(f"[WHISPER] Loading model '{model_name}' for word timestamps...")
            _WHISPER_MODEL = whisper.load_model(model_name)
        result = _WHISPER_MODEL.transcribe(str(wav_path), word_timestamps=True, fp16=False)
        words = []
        for seg in result.get("segments", []):
            for wd in seg.get("words", []):
                token = str(wd.get("word", "")).strip()
                if not token:
                    continue
                words.append(
                    {
                        "word": token,
                        "startSec": round(max(0.0, float(wd.get("start", 0.0))), 3),
                        "endSec": round(max(0.05, float(wd.get("end", 0.05))), 3),
                    }
                )
        if words:
            return words
    except Exception as err:
        print(f"[WARN] Whisper alignment unavailable ({err}); using energy-weighted fallback.", file=sys.stderr)
    return estimate_word_timestamps(text, duration_sec)


async def synth_edge_tts(text: str, voice: str, out_wav: Path):
    import edge_tts  # type: ignore

    tmp_mp3 = out_wav.with_suffix(".mp3")
    communicate = edge_tts.Communicate(text=text, voice=voice, rate="+0%")
    await communicate.save(str(tmp_mp3))
    subprocess.check_call(
        ["ffmpeg", "-y", "-i", str(tmp_mp3), "-ar", str(TARGET_SAMPLE_RATE), "-ac", "1", str(out_wav)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    tmp_mp3.unlink(missing_ok=True)


def synth_gemini_tts(text: str, voice_name: str, style: str, out_wav: Path):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Gemini TTS selected, but GEMINI_API_KEY is not set.")

    prompt = f"Speak in this tone ({style}): {text}" if style else text
    payload = json.dumps(
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseModalities": ["AUDIO"],
                "speechConfig": {
                    "voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice_name}}
                },
            },
        }
    ).encode("utf-8")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent?key={api_key}"
    req = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        body = json.loads(resp.read().decode("utf-8"))

    part = body["candidates"][0]["content"]["parts"][0]["inlineData"]
    raw_bytes = base64.b64decode(part["data"])
    mime = part.get("mimeType", "audio/pcm")
    tmp = out_wav.with_suffix(".gem_raw")
    tmp.write_bytes(raw_bytes)
    try:
        cmd = ["ffmpeg", "-y"]
        if "pcm" in mime.lower() or "l16" in mime.lower():
            cmd.extend(["-f", "s16le", "-ar", "24000", "-ac", "1"])
        cmd.extend(["-i", str(tmp), "-ar", str(TARGET_SAMPLE_RATE), "-ac", "1", str(out_wav)])
        subprocess.check_call(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finally:
        tmp.unlink(missing_ok=True)


def add_tone(buf: list[float], start_sec: float, freqs: list[float], length_sec: float, amp: float, sr: int):
    s0 = int(round(start_sec * sr))
    n = int(round(length_sec * sr))
    if s0 >= len(buf) or n <= 0:
        return
    if s0 < 0:
        n += s0
        s0 = 0
    n = min(n, len(buf) - s0)
    freq_count = max(1, len(freqs))
    two_pi = 2.0 * math.pi
    decay = -3.6 / max(0.05, length_sec)
    for i in range(n):
        t = i / float(sr)
        env = min(1.0, t / 0.012) * math.exp(decay * t)
        val = sum(math.sin(two_pi * f * t) for f in freqs)
        buf[s0 + i] += (val / freq_count) * env * amp


def midi_hz(m: int) -> float:
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def build_timeline(project: dict, audio_durations: list):
    fps = 30 if project.get("fps") == 30 else 24
    scenes = project.get("scenes", [])
    entries = []
    speech_windows = []
    cursor_frame = 0

    for i, scene in enumerate(scenes):
        override = audio_durations[i] if i < len(audio_durations) else None
        has_voice = override is not None and override > 0.05
        voice_dur = float(override) if has_voice else 0.0
        base_dur = float(scene.get("durationSec") or 1.2)
        min_req = max(base_dur, voice_dur + SCENE_TAIL_GAP_SEC, 1.0) if has_voice else max(base_dur, 1.0)
        frame_count = max(12, math.ceil(min_req * fps - 1e-3))

        start_frame = cursor_frame
        end_frame = start_frame + frame_count
        start_sec = start_frame / float(fps)
        duration_sec = frame_count / float(fps)
        end_sec = end_frame / float(fps)

        voice_start_sec = start_sec
        voice_end_sec = min(end_sec, voice_start_sec + voice_dur) if has_voice else start_sec
        if has_voice:
            speech_windows.append({"startOffset": voice_start_sec, "endOffset": voice_end_sec})

        transition = scene.get("transition") or ("iris" if i == 0 else "fade")
        sfx_cue = scene.get("sfxCue") or "none"

        entries.append(
            {
                "sceneId": scene["id"],
                "sceneIndex": i,
                "isFirstScene": i == 0,
                "isLastScene": i == len(scenes) - 1,
                "startFrame": start_frame,
                "frameCount": frame_count,
                "endFrame": end_frame,
                "startSec": start_sec,
                "durationSec": duration_sec,
                "endSec": end_sec,
                "voiceStartSec": voice_start_sec,
                "voiceDurationSec": voice_dur,
                "voiceEndSec": voice_end_sec,
                "captionStartSec": start_sec + 0.06,
                "captionEndSec": max(start_sec + 0.5, end_sec - 0.12),
                "sfxCue": sfx_cue,
                "sfxAtSec": start_sec if sfx_cue == "none" else start_sec + 0.03,
                "transition": transition,
                "transitionInSec": 0.32 if transition == "iris" else 0.22,
                "transitionOutSec": 0.24,
            }
        )
        cursor_frame = end_frame

    return {
        "fps": fps,
        "totalFrames": cursor_frame,
        "totalDurationSec": cursor_frame / float(fps),
        "scenes": entries,
        "speechWindows": speech_windows,
    }


async def main():
    if len(sys.argv) < 2:
        print(
            "Usage: python3 scripts/generate-tts-and-lipsync.py <project.json> [edge|gemini] [cache_dir] [whisper_model]",
            file=sys.stderr,
        )
        sys.exit(1)

    project_path = Path(sys.argv[1])
    engine = (sys.argv[2] if len(sys.argv) > 2 else "edge").lower()
    cache_dir = Path(sys.argv[3] if len(sys.argv) > 3 else ".scene-cache")
    whisper_model = sys.argv[4] if len(sys.argv) > 4 else "base"
    cache_dir.mkdir(parents=True, exist_ok=True)

    project = json.loads(project_path.read_text(encoding="utf-8"))
    chars_by_id = {c["id"]: c for c in project.get("characters", [])}

    audio_durations = []
    scene_wavs: list[Path | None] = []

    for scene in project.get("scenes", []):
        ah = compute_audio_hash(scene, chars_by_id, engine)
        wav_path = cache_dir / f"audio_{ah}.wav"
        meta_path = cache_dir / f"audio_{ah}.whisper.json"
        text = scene.get("narrationText", "").strip()

        if wav_path.exists() and meta_path.exists():
            print(f"[CACHE HIT] {scene['id']} ({ah})")
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            duration = float(meta["durationSec"])
            word_ts = meta["wordTimestamps"]
        elif text:
            speaker = chars_by_id.get(scene.get("speakerCharacterId"), {})
            print(f"[TTS:{engine}] Synthesizing {scene['id']}...")
            if engine == "gemini":
                synth_gemini_tts(
                    text,
                    speaker.get("voiceName", project.get("narratorVoice", "Kore")),
                    scene.get("voiceStyle", ""),
                    wav_path,
                )
            else:
                edge_voice = speaker.get(
                    "edgeVoiceId", project.get("narratorEdgeVoice", "en-US-AriaNeural")
                )
                await synth_edge_tts(text, edge_voice, wav_path)

            samples, sr = read_wav_mono_f32(wav_path, TARGET_SAMPLE_RATE)
            duration = round(max(0.4, len(samples) / float(sr)), 3)
            word_ts = align_words_with_whisper(wav_path, text, duration, whisper_model)
            meta_path.write_text(
                json.dumps({"durationSec": duration, "wordTimestamps": word_ts}, indent=2),
                encoding="utf-8",
            )
        else:
            audio_durations.append(None)
            scene_wavs.append(None)
            continue

        scene.setdefault("audio", {})
        scene["audio"]["durationSec"] = duration
        scene["audio"]["wordTimestamps"] = word_ts
        scene["audio"]["source"] = "gemini"
        scene["audio"]["byteSize"] = wav_path.stat().st_size
        scene["durationSec"] = round(max(float(scene.get("durationSec") or 1.0), duration + SCENE_TAIL_GAP_SEC), 3)
        audio_durations.append(duration)
        scene_wavs.append(wav_path)

    timeline = build_timeline(project, audio_durations)
    for idx, entry in enumerate(timeline["scenes"]):
        project["scenes"][idx]["durationSec"] = round(entry["durationSec"], 6)

    project_path.write_text(json.dumps(project, indent=2), encoding="utf-8")
    (cache_dir / "timeline.json").write_text(json.dumps(timeline, indent=2), encoding="utf-8")
    print(f"[TIMELINE] {timeline['totalFrames']} frames ({timeline['totalDurationSec']:.2f}s @ {timeline['fps']}fps)")

    # Mix master soundtrack with voice ducking
    mix = project.get("audioMix") or {}
    mood = mix.get("musicMood", "warm")
    voice_vol = float(mix.get("voiceVolume", 1.0))
    music_vol = float(mix.get("musicVolume", 0.24)) if mood != "none" else 0.0
    sfx_vol = float(mix.get("sfxVolume", 0.45))
    ducking = bool(mix.get("duckingEnabled", True))

    sr = TARGET_SAMPLE_RATE
    total_samples = max(1, int(round(timeline["totalDurationSec"] * sr)))
    voice_track = [0.0] * total_samples
    music_track = [0.0] * total_samples
    sfx_track = [0.0] * total_samples

    mood_patterns = {
        "warm": (94, [60, 64, 67, 72, 67, 64, 62, 67], [48, 43]),
        "playful": (122, [67, 71, 74, 0, 72, 69, 67, 0], [43, 48]),
        "comedy": (116, [64, 0, 67, 0, 72, 71, 69, 0], [48, 45]),
        "calm": (68, [60, 0, 64, 0, 67, 0, 71, 0], [48, 45]),
        "suspense": (102, [57, 0, 60, 59, 57, 0, 56, 0], [45, 44]),
    }

    if music_vol > 0.01 and mood in mood_patterns:
        bpm, melody, bass = mood_patterns[mood]
        step_sec = 60.0 / bpm / 2.0
        step = 0
        while step * step_sec < timeline["totalDurationSec"]:
            note = melody[step % len(melody)]
            if note > 0:
                add_tone(music_track, step * step_sec, [midi_hz(note)], step_sec * 1.1, 0.20, sr)
            if step % 4 == 0:
                bn = bass[(step // 4) % len(bass)]
                add_tone(music_track, step * step_sec, [midi_hz(bn)], step_sec * 3.8, 0.14, sr)
            step += 1

    fade_n = int(0.012 * sr)
    for idx, entry in enumerate(timeline["scenes"]):
        wp = scene_wavs[idx]
        if wp and wp.exists():
            seg, _ = read_wav_mono_f32(wp, sr)
            s0 = int(round((entry["startFrame"] / float(timeline["fps"])) * sr))
            n = min(len(seg), total_samples - s0)
            for j in range(max(0, n)):
                ramp = min(1.0, j / max(1, fade_n), (n - j) / max(1, fade_n))
                voice_track[s0 + j] += seg[j] * voice_vol * ramp
        if sfx_vol > 0.01 and entry["sfxCue"] != "none":
            t0 = entry["sfxAtSec"]
            if entry["sfxCue"] == "ding":
                add_tone(sfx_track, t0, [880.0, 1760.0], 0.45, 0.18, sr)
            elif entry["sfxCue"] == "sparkle":
                for k, f in enumerate([1046.5, 1318.5, 1567.9, 2093.0]):
                    add_tone(sfx_track, t0 + k * 0.055, [f], 0.26, 0.15, sr)
            else:
                add_tone(sfx_track, t0, [420.0, 640.0], 0.14, 0.14, sr)

    env = [music_vol] * total_samples
    if ducking and music_vol > 0.01 and timeline["speechWindows"]:
        duck = music_vol * 0.28
        for w in timeline["speechWindows"]:
            i0 = max(0, int(round(w["startOffset"] * sr)))
            i1 = min(total_samples, int(round(w["endOffset"] * sr)))
            for j in range(i0, i1):
                env[j] = duck

    mixed = [
        voice_track[i] + music_track[i] * env[i] + sfx_track[i] * sfx_vol
        for i in range(total_samples)
    ]
    peak = max((abs(x) for x in mixed), default=0.0)
    if peak > 0.96:
        gain = 0.96 / peak
        mixed = [x * gain for x in mixed]

    mixed_out = cache_dir / "mixed_final.wav"
    write_wav_mono_pcm16(mixed_out, mixed, sr)
    print(f"[MIX] Wrote {mixed_out} ({len(mixed) / sr:.2f}s)")


if __name__ == "__main__":
    asyncio.run(main())
