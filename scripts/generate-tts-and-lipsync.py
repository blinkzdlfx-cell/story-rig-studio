"""Rendering pipeline compatibility check: Kokoro runtime is validated in CI.

StoryRig Studio — Hybrid TTS, Audio Mixer & Authoritative Timeline Sync
Generates missing scene voiceovers (Edge TTS, Piper TTS, or Gemini TTS),
computes Rhubarb-compatible viseme timelines, builds the authoritative
frame-quantized timeline shared with render-scene.mjs, and mixes the full
master audio track (voices + procedural music + cartoon SFX + voice ducking).
"""

import array
import asyncio
import base64
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import urllib.request
import wave
from pathlib import Path

try:
    import numpy as np  # type: ignore
    import soundfile as sf  # type: ignore

    HAS_NUMPY_SF = True
except Exception:
    np = None
    sf = None
    HAS_NUMPY_SF = False

SCENE_TAIL_GAP_SEC = 0.18
TARGET_SAMPLE_RATE = 24000


def fnv1a_32(text: str) -> str:
    h = 2166136261
    for ch in text:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return f"{h:08x}"


def compute_audio_hash(scene: dict, chars_by_id: dict, engine: str, gemini_model: str = "") -> str:
    if scene.get("audioHash"):
        return str(scene["audioHash"])
    speaker = chars_by_id.get(scene.get("speakerCharacterId"), {})
    if speaker:
        rate_val = speaker.get("speakingRate", 1)
        try:
            rate_num = float(rate_val)
            rate_str = str(int(rate_num)) if rate_num.is_integer() else str(rate_num)
        except Exception:
            rate_str = "1"
        kokoro_id = speaker.get("kokoroVoiceId") or "af_heart"
        pitch_val = int(speaker.get("pitchOffset") or 0)
        speaker_voice = (
            f"{speaker.get('voiceName', '')}:{kokoro_id}:{rate_str}:{speaker.get('edgeVoiceId', '')}:{pitch_val}"
        )
    else:
        speaker_voice = ""
    payload = json.dumps(
        {
            "narrationText": scene.get("narrationText", ""),
            "speakerVoice": speaker_voice,
            "voiceStyle": scene.get("voiceStyle", "") or "",
            "ttsEngine": engine,
            "geminiTtsModel": gemini_model if engine == "gemini" else "",
        },
        separators=(",", ":"),
    )
    return fnv1a_32(payload)


def read_wav_mono_f32(wav_path: Path, target_sr: int = TARGET_SAMPLE_RATE):
    """Reads a WAV file into mono float lists/arrays normalized to [-1, 1] at target_sr."""
    if HAS_NUMPY_SF:
        data, sr = sf.read(str(wav_path), dtype="float32")
        if data.ndim > 1:
            data = data.mean(axis=1)
        if sr != target_sr and len(data) > 0:
            x_old = np.linspace(0.0, 1.0, len(data))
            new_len = max(1, int(round(len(data) * target_sr / sr)))
            data = np.interp(np.linspace(0.0, 1.0, new_len), x_old, data).astype(np.float32)
        return data.tolist(), target_sr

    with wave.open(str(wav_path), "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        sr = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)

    if sampwidth == 2:
        arr = array.array("h")
        arr.frombytes(raw)
        scale = 1.0 / 32768.0
        samples = [v * scale for v in arr]
    elif sampwidth == 1:
        samples = [((b - 128) / 128.0) for b in raw]
    else:
        raise RuntimeError(f"Unsupported WAV sample width {sampwidth} in {wav_path}")

    if channels > 1:
        mono = []
        for i in range(0, len(samples), channels):
            frame = samples[i : i + channels]
            mono.append(sum(frame) / len(frame))
        samples = mono

    if sr != target_sr and len(samples) > 1:
        new_len = max(1, int(round(len(samples) * target_sr / sr)))
        resampled = []
        max_idx = len(samples) - 1
        for i in range(new_len):
            pos = (i * max_idx) / max(1, new_len - 1)
            lo = int(math.floor(pos))
            hi = min(max_idx, lo + 1)
            frac = pos - lo
            resampled.append(samples[lo] * (1.0 - frac) + samples[hi] * frac)
        samples = resampled

    return samples, target_sr


def write_wav_mono_pcm16(wav_path: Path, samples: list[float], sr: int = TARGET_SAMPLE_RATE):
    if HAS_NUMPY_SF:
        arr = np.clip(np.asarray(samples, dtype=np.float32), -1.0, 1.0)
        sf.write(str(wav_path), arr, sr, subtype="PCM_16")
        return

    pcm = array.array(
        "h",
        [max(-32768, min(32767, int(round(s * 32767.0)))) for s in samples],
    )
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def compute_visemes_from_samples(samples: list[float], sr: int):
    duration = max(0.05, len(samples) / float(sr))
    frame_sec = 0.065
    win = max(1, int(sr * frame_sec))
    rms = []
    zcr = []
    for i in range(0, len(samples), win):
        chunk = samples[i : i + win]
        if not chunk:
            continue
        rms.append(math.sqrt(sum(x * x for x in chunk) / len(chunk)))
        if len(chunk) > 1:
            crossings = sum(
                1 for j in range(1, len(chunk)) if (chunk[j - 1] >= 0) != (chunk[j] >= 0)
            )
            zcr.append(crossings / float(len(chunk) - 1))
        else:
            zcr.append(0.1)

    peak = max(rms) if rms else 0.01
    cues = []
    current = "X"
    start = 0.0
    for idx, val in enumerate(rms):
        norm = val / peak if peak > 0 else 0.0
        z = zcr[idx] if idx < len(zcr) else 0.1
        if norm < 0.08:
            shape = "X"
        elif norm < 0.20:
            shape = "A"
        elif norm < 0.35:
            shape = "B" if z > 0.16 else "G"
        elif norm < 0.55:
            shape = "C" if z > 0.12 else "E"
        elif norm < 0.72:
            shape = "H" if z > 0.09 else "F"
        else:
            shape = "D"

        t = idx * frame_sec
        if shape != current:
            if t > start:
                cues.append({"startSec": round(start, 3), "endSec": round(t, 3), "mouthShape": current})
            current = shape
            start = t

    if duration > start:
        cues.append({"startSec": round(start, 3), "endSec": round(duration, 3), "mouthShape": current})

    return round(duration, 3), cues


def align_words_to_speech_windows(text: str, duration_sec: float, cues: list[dict]) -> list[dict]:
    """Exact mirror of src/lib/lipsync.ts alignWordsToVisemes()."""
    words = [w for w in text.strip().split() if w]
    if not words:
        return []

    speech_windows = [
        c for c in cues if c.get("mouthShape") != "X" and float(c.get("endSec", 0)) > float(c.get("startSec", 0))
    ]
    speech_start = float(speech_windows[0]["startSec"]) if speech_windows else 0.08
    speech_end = (
        max(speech_start + 0.35, float(speech_windows[-1]["endSec"]))
        if speech_windows
        else max(0.45, duration_sec - 0.15)
    )

    weights = []
    for w in words:
        letters = len(re.sub(r"[^a-zA-Z0-9]", "", w))
        pause = 2.8 if re.search(r"[.!?]$", w) else (1.4 if re.search(r"[,;:—-]$", w) else 0.0)
        weights.append(max(1.8, letters + 1.2 + pause))

    total_weight = sum(weights) or 1.0
    span = max(0.4, speech_end - speech_start)
    cursor = speech_start
    result = []
    for w, wt in zip(words, weights):
        seg = (wt / total_weight) * span
        result.append(
            {
                "word": w,
                "startSec": round(cursor, 3),
                "endSec": round(cursor + seg, 3),
            }
        )
        cursor += seg
    return result


def run_rhubarb_lipsync(wav_path: Path, text: str, samples: list[float], sr: int):
    """Runs Rhubarb Lip Sync CLI if installed; otherwise uses deterministic acoustic visemes."""
    rhubarb_bin = shutil.which("rhubarb")
    wav_dur = round(max(0.05, len(samples) / float(sr)), 3)
    if rhubarb_bin:
        dialog_path = wav_path.with_suffix(".dialog.txt")
        try:
            cmd = [rhubarb_bin, "-f", "json", "-r", "phonetic"]
            if text.strip():
                dialog_path.write_text(text.strip(), encoding="utf-8")
                cmd.extend(["-d", str(dialog_path)])
            cmd.append(str(wav_path))
            proc = subprocess.run(cmd, capture_output=True, text=True, check=True, timeout=60)
            parsed = json.loads(proc.stdout)
            raw_cues = parsed.get("mouthCues") or []
            cues = [
                {
                    "startSec": round(float(c["start"]), 3),
                    "endSec": round(float(c["end"]), 3),
                    "mouthShape": str(c["value"]),
                }
                for c in raw_cues
                if str(c.get("value", "")) in {"A", "B", "C", "D", "E", "F", "G", "H", "X"}
            ]
            if cues:
                meta_dur = float((parsed.get("metadata") or {}).get("duration") or wav_dur)
                return round(meta_dur, 3), cues
        except Exception as err:
            print(f"[WARN] Rhubarb failed on {wav_path.name}, using acoustic fallback: {err}", file=sys.stderr)
        finally:
            dialog_path.unlink(missing_ok=True)

    return compute_visemes_from_samples(samples, sr)


def resolve_timeline_transition(scene: dict, scene_index: int, total_scenes: int) -> str:
    if scene.get("transition"):
        return scene["transition"]
    if scene_index == 0 or scene_index == total_scenes - 1:
        return "iris"
    return "fade" if scene_index % 2 == 0 else "wipe"


def infer_character_species(ch: dict) -> str:
    rig = ch.get("rig") or {}
    if rig.get("species"):
        return rig["species"]
    text = f"{ch.get('name', '')} {ch.get('role', '')}".lower()
    if re.search(r"\b(rat|rodent)\b", text):
        return "rat"
    if re.search(r"\b(mouse|mice)\b", text):
        return "mouse"
    if re.search(r"\b(cat|kitten|kitty)\b", text):
        return "cat"
    if re.search(r"\b(dog|puppy|pup)\b", text):
        return "dog"
    if re.search(r"\b(bird|crow|owl|parrot|duck)\b", text):
        return "bird"
    if re.search(r"\b(rabbit|bunny|hare)\b", text):
        return "rabbit"
    if re.search(r"\b(fox|vixen)\b", text):
        return "fox"
    if re.search(r"\b(bear|cub|panda)\b", text):
        return "bear"
    if rig.get("hairStyle") == "fox_ears":
        return "fox"
    if rig.get("hairStyle") == "robot_dome" or re.search(r"\b(robot|bot|droid|mech)\b", text):
        return "robot"
    return "human"


def resolve_timeline_sfx(scene: dict, project: dict, scene_index: int) -> str:
    if scene.get("sfxCue"):
        return scene["sfxCue"]
    bg = scene.get("background") or {}
    props = bg.get("props") or []
    ctx_text = f"{scene.get('title', '')} {scene.get('narrationText', '')} {' '.join(props)}".lower()
    if bg.get("preset") == "rainy_alley" or re.search(r"\b(rain|storm|drizzle)\b", ctx_text):
        return "rain"
    if re.search(r"\b(cage|birdcage|lock|latch|bars|door shut|trapped)\b", ctx_text):
        return "latch"
    active = scene.get("activeCharacters") or []
    if any(c.get("pose") == "excited" for c in active) or re.search(r"\b(jump|hop|bounce|boing|leap)\b", ctx_text):
        return "boing"
    beats = scene.get("beats") or []
    if any(b.get("action") == "celebrate" for b in beats):
        return "sparkle"
    if any(b.get("action") == "hand_over" for b in beats):
        return "pop"
    if any(c.get("emotion") == "surprised" for c in active) or re.search(r"\b(magic|sparkle|shine|wow|discover|gold|treasure)\b", ctx_text):
        return "sparkle"
    if any(c.get("pose") == "walk" for c in active):
        return "footstep"
    if re.search(r"\b(fall|crash|bang|boom|drop|slam|thud)\b", ctx_text):
        return "thud"
    if bg.get("preset") in ("forest_clearing", "meadow_hills") and bg.get("timeOfDay") != "night":
        return "birds"
    chars_by_id = {c["id"]: c for c in project.get("characters", [])}
    if any(
        infer_character_species(chars_by_id[a["characterId"]]) == "bird"
        for a in active
        if a.get("characterId") in chars_by_id
    ):
        return "birds"
    if scene_index == 0:
        return "ding"
    if (scene.get("explainerVisuals") or []) or any(c.get("emotion") == "happy" for c in active):
        return "pop"
    return "whoosh"


def resolve_timeline_music_mood(project: dict) -> str:
    mix = project.get("audioMix") or {}
    if mix.get("musicMood"):
        return mix["musicMood"]
    text = f"{project.get('title', '')} {project.get('synopsis', '')} {project.get('prompt', '')}".lower()
    if re.search(r"\b(mystery|secret|dark|scary|danger|trap|prison|cage|escape|chase|storm|night)\b", text):
        return "suspense"
    if re.search(r"\b(funny|silly|laugh|joke|prank|goofy|comedy|cheese|clumsy|oops)\b", text):
        return "comedy"
    if re.search(r"\b(happy|adventure|play|fun|party|dance|friend|cartoon|magic|puppy|kitten)\b", text):
        return "playful"
    if re.search(r"\b(calm|peace|sleep|nature|documentary|history|learn|science|gentle)\b", text):
        return "calm"
    return "warm"


def build_authoritative_timeline(project: dict, audio_durations_override: list):
    """Exact mirror of src/lib/timeline.ts buildProjectTimeline()."""
    fps = 30 if project.get("fps") == 30 else 24
    scenes = project.get("scenes", [])
    entries = []
    speech_windows = []
    cursor_frame = 0

    for i, scene in enumerate(scenes):
        override = audio_durations_override[i] if i < len(audio_durations_override) else None
        audio = scene.get("audio") or {}
        has_voice = (override is not None and override > 0.05) or (
            bool(audio.get("blobKey") or audio.get("source") == "gemini")
            and float(audio.get("durationSec") or 0) > 0.05
        )
        voice_dur = (
            max(0.05, float(override) if (override is not None and override > 0) else float(audio.get("durationSec") or 0))
            if has_voice
            else 0.0
        )

        base_scene_dur = float(scene.get("durationSec") or 0.8)
        min_required = (
            max(base_scene_dur, voice_dur + SCENE_TAIL_GAP_SEC, 0.8)
            if has_voice
            else max(base_scene_dur, 0.8)
        )
        frame_count = max(12, math.ceil(min_required * fps - 1e-3))
        start_frame = cursor_frame
        end_frame = start_frame + frame_count
        start_sec = start_frame / float(fps)
        duration_sec = frame_count / float(fps)
        end_sec = end_frame / float(fps)

        voice_start_sec = start_sec
        voice_end_sec = min(end_sec, voice_start_sec + voice_dur) if has_voice else start_sec
        if has_voice:
            speech_windows.append({"startOffset": voice_start_sec, "endOffset": voice_end_sec})

        caption_start = start_sec + 0.08
        caption_end = (
            max(caption_start + 0.4, voice_end_sec - 0.08)
            if has_voice
            else max(caption_start + 0.4, end_sec - 0.14)
        )

        transition = resolve_timeline_transition(scene, i, len(scenes))
        t_in = 0.38 if transition == "iris" else (0.28 if transition == "wipe" else 0.18)
        t_out = 0.32 if transition == "iris" else (0.22 if transition == "wipe" else 0.15)
        sfx_cue = resolve_timeline_sfx(scene, project, i)
        sfx_at = start_sec if sfx_cue == "none" else start_sec + 0.03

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
                "captionStartSec": caption_start,
                "captionEndSec": caption_end,
                "sfxCue": sfx_cue,
                "sfxAtSec": sfx_at,
                "transition": transition,
                "transitionInSec": t_in,
                "transitionOutSec": t_out,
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


def synth_kokoro_tts(text: str, speaker: dict, out_wav: Path):
    try:
        from kokoro import KPipeline  # type: ignore
    except Exception as err:
        raise RuntimeError(
            f"Kokoro TTS requested, but 'kokoro' package is not installed ({err}). "
            "Install with: pip install kokoro soundfile numpy"
        )

    voice_id = str(speaker.get("kokoroVoiceId") or "af_heart").strip() or "af_heart"
    lang_code = voice_id[0] if voice_id[0] in {"a", "b", "e", "f", "h", "i", "j", "p", "z"} else "a"
    speed = float(speaker.get("speakingRate") or 1.0)
    speed = max(0.75, min(1.35, speed))

    pipeline = KPipeline(lang_code=lang_code)
    chunks = []
    for _gs, _ps, audio in pipeline(text, voice=voice_id, speed=speed):
        if audio is not None:
            chunks.extend(audio.tolist() if hasattr(audio, "tolist") else list(audio))

    if not chunks:
        raise RuntimeError(f"Kokoro TTS generated empty audio for voice '{voice_id}'.")

    # Kokoro outputs 24000 Hz mono floats; match TARGET_SAMPLE_RATE directly
    write_wav_mono_pcm16(out_wav, [float(s) for s in chunks], TARGET_SAMPLE_RATE)


async def synth_edge_tts(text: str, voice: str, pitch_pct: int, out_mp3: Path):
    import edge_tts  # type: ignore

    pitch = f"{pitch_pct:+d}Hz" if pitch_pct else "+0Hz"
    communicate = edge_tts.Communicate(text=text, voice=voice, rate="+0%", pitch=pitch)
    await communicate.save(str(out_mp3))


def synth_piper_tts(text: str, speaker: dict, out_wav: Path):
    piper_bin = shutil.which("piper")
    if not piper_bin:
        raise RuntimeError("Piper TTS requested, but 'piper' binary is not installed.")
    model_path = os.environ.get("PIPER_MODEL_PATH") or speaker.get("piperModelPath")
    if not model_path or not Path(model_path).exists():
        raise RuntimeError(
            "Piper TTS requested, but PIPER_MODEL_PATH is missing or does not exist."
        )
    raw_wav = out_wav.with_suffix(".piper.wav")
    subprocess.run(
        [piper_bin, "--model", str(model_path), "--output_file", str(raw_wav)],
        input=text.encode("utf-8"),
        check=True,
    )
    subprocess.check_call(
        ["ffmpeg", "-y", "-i", str(raw_wav), "-ar", str(TARGET_SAMPLE_RATE), "-ac", "1", str(out_wav)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    raw_wav.unlink(missing_ok=True)


def synth_gemini_tts(text: str, speaker: dict, style: str, model: str, out_wav: Path):
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("Gemini TTS requested, but GEMINI_API_KEY environment variable is not set.")

    voice_name = speaker.get("voiceName", "Kore")
    prompt = f"Speak in this style ({style}): {text}" if style else text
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
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    req = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        body = json.loads(resp.read().decode("utf-8"))

    part = body["candidates"][0]["content"]["parts"][0]["inlineData"]
    audio_bytes = base64.b64decode(part["data"])
    mime = part.get("mimeType", "audio/pcm")
    tmp_in = out_wav.with_suffix(".gem_raw")
    tmp_in.write_bytes(audio_bytes)
    try:
        if "pcm" in mime.lower() or "L16" in mime:
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "s16le",
                    "-ar",
                    "24000",
                    "-ac",
                    "1",
                    "-i",
                    str(tmp_in),
                    "-ar",
                    str(TARGET_SAMPLE_RATE),
                    "-ac",
                    "1",
                    str(out_wav),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(tmp_in),
                    "-ar",
                    str(TARGET_SAMPLE_RATE),
                    "-ac",
                    "1",
                    str(out_wav),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    finally:
        tmp_in.unlink(missing_ok=True)


def mp3_to_wav(in_path: Path, out_wav: Path):
    subprocess.check_call(
        ["ffmpeg", "-y", "-i", str(in_path), "-ar", str(TARGET_SAMPLE_RATE), "-ac", "1", str(out_wav)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def add_tone(buf: list[float], start_sec: float, freqs: list[float], length_sec: float, amp: float, sr: int):
    s0 = int(round(start_sec * sr))
    n = int(round(length_sec * sr))
    if s0 >= len(buf) or n <= 0:
        return
    if s0 < 0:
        n += s0
        s0 = 0
    n = min(n, len(buf) - s0)
    if n <= 0:
        return
    freq_count = max(1, len(freqs))
    two_pi = 2.0 * math.pi
    decay_rate = -3.6 / max(0.05, length_sec)
    for i in range(n):
        t = i / float(sr)
        env = min(1.0, t / 0.012) * math.exp(decay_rate * t)
        val = 0.0
        for f in freqs:
            val += math.sin(two_pi * f * t)
        buf[s0 + i] += (val / freq_count) * env * amp


def midi_hz(m: int) -> float:
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


async def main():
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/generate-tts-and-lipsync.py <project.json> [tts_engine] [cache_dir]", file=sys.stderr)
        sys.exit(1)

    project_path = Path(sys.argv[1])
    engine = sys.argv[2] if len(sys.argv) > 2 else "kokoro"
    cache_dir = Path(sys.argv[3] if len(sys.argv) > 3 else ".scene-cache")
    cache_dir.mkdir(parents=True, exist_ok=True)

    project = json.loads(project_path.read_text(encoding="utf-8"))
    chars_by_id = {c["id"]: c for c in project.get("characters", [])}
    gemini_model = project.get("geminiTtsModel", "gemini-3.8-flash-lite-tts")

    audio_durations_sec = []
    scene_wavs: list[Path | None] = []

    for scene in project.get("scenes", []):
        ah = compute_audio_hash(scene, chars_by_id, engine, gemini_model)
        scene["audioHash"] = ah

        wav_path = cache_dir / f"audio_{ah}.wav"
        meta_path = cache_dir / f"audio_{ah}.lipsync.json"
        text = scene.get("narrationText", "").strip()

        if wav_path.exists() and meta_path.exists():
            print(f"[CACHE HIT] Audio for Scene {scene['id']} ({ah})")
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            duration = float(meta["durationSec"])
            cues = meta["visemeTimeline"]
            word_ts = meta.get("wordTimestamps") or align_words_to_speech_windows(text, duration, cues)
        elif text:
            print(f"[TTS:{engine}] Rendering voiceover for Scene {scene['id']} ({ah})")
            speaker = chars_by_id.get(scene.get("speakerCharacterId"), {})
            voice = speaker.get("edgeVoiceId", "en-US-AriaNeural")
            pitch = int(speaker.get("pitchOffset", 0))
            style = scene.get("voiceStyle", "")

            if engine == "kokoro":
                synth_kokoro_tts(text, speaker, wav_path)
            elif engine == "edge":
                tmp_mp3 = cache_dir / f"audio_{ah}.mp3"
                await synth_edge_tts(text, voice, pitch, tmp_mp3)
                mp3_to_wav(tmp_mp3, wav_path)
                tmp_mp3.unlink(missing_ok=True)
            elif engine == "piper":
                synth_piper_tts(text, speaker, wav_path)
            elif engine == "gemini":
                synth_gemini_tts(text, speaker, style, gemini_model, wav_path)
            else:
                raise RuntimeError(f"Unsupported tts_engine '{engine}'. Expected kokoro, edge, piper, or gemini.")

            if not wav_path.exists() or wav_path.stat().st_size <= 44:
                raise RuntimeError(f"TTS produced empty audio output for scene {scene['id']}.")

            samples, sr = read_wav_mono_f32(wav_path, TARGET_SAMPLE_RATE)
            if len(samples) == 0:
                raise RuntimeError(f"Decoded zero audio samples for scene {scene['id']}.")
            duration, cues = run_rhubarb_lipsync(wav_path, text, samples, sr)
            word_ts = align_words_to_speech_windows(text, duration, cues)
            meta_path.write_text(
                json.dumps(
                    {
                        "durationSec": duration,
                        "visemeTimeline": cues,
                        "wordTimestamps": word_ts,
                    },
                    indent=2,
                ),
                encoding="utf-8",
            )
        else:
            audio_durations_sec.append(None)
            scene_wavs.append(None)
            continue

        # ALWAYS sync cached or newly generated audio metadata onto project JSON
        scene.setdefault("audio", {})
        scene["audio"]["durationSec"] = duration
        scene["audio"]["visemeTimeline"] = cues
        scene["audio"]["wordTimestamps"] = word_ts
        scene["audio"]["source"] = "gemini"
        scene["audio"]["byteSize"] = wav_path.stat().st_size
        scene["durationSec"] = round(max(float(scene.get("durationSec") or 0.8), duration + SCENE_TAIL_GAP_SEC), 3)
        audio_durations_sec.append(duration)
        scene_wavs.append(wav_path)

    timeline = build_authoritative_timeline(project, audio_durations_sec)

    # Persist authoritative scene durations onto project JSON as well
    for idx, entry in enumerate(timeline["scenes"]):
        project["scenes"][idx]["durationSec"] = round(entry["durationSec"], 6)

    project_path.write_text(json.dumps(project, indent=2), encoding="utf-8")
    timeline_path = cache_dir / "timeline.json"
    timeline_path.write_text(json.dumps(timeline, indent=2), encoding="utf-8")
    print(f"[TIMELINE] Total {timeline['totalFrames']} frames ({timeline['totalDurationSec']:.3f}s @ {timeline['fps']}fps) -> {timeline_path}")

    # Synthesize sample-accurate mixed audio matching exact timeline totalDurationSec
    mix = project.get("audioMix") or {}
    music_mood = resolve_timeline_music_mood(project)
    voice_vol = float(mix.get("voiceVolume", 1.0))
    music_vol = float(mix.get("musicVolume", 0.28)) if music_mood != "none" else 0.0
    sfx_vol = float(mix.get("sfxVolume", 0.48))
    ducking = bool(mix.get("duckingEnabled", True))

    sr = TARGET_SAMPLE_RATE
    total_samples = max(1, int(round(timeline["totalDurationSec"] * sr)))
    voice_track = [0.0] * total_samples
    sfx_track = [0.0] * total_samples
    music_track = [0.0] * total_samples

    mood_notes = {
        "warm": (94, [60, 64, 67, 72, 67, 64, 62, 67, 69, 64, 60, 64, 65, 69, 72, 69], [48, 43, 45, 41]),
        "playful": (122, [67, 71, 74, 0, 72, 69, 67, 0, 69, 72, 76, 74, 71, 67, 62, 0], [43, 48, 45, 50]),
        "comedy": (116, [64, 0, 67, 0, 72, 71, 69, 0, 65, 0, 69, 0, 74, 72, 71, 67], [48, 45, 41, 43]),
        "calm": (68, [60, 0, 64, 0, 67, 0, 71, 0, 62, 0, 65, 0, 69, 0, 67, 0], [48, 45, 41, 43]),
        "suspense": (102, [57, 0, 60, 59, 57, 0, 56, 0, 57, 0, 60, 63, 62, 60, 59, 0], [45, 44, 45, 40]),
    }

    if music_vol > 0.01 and music_mood in mood_notes:
        bpm, melody, bass = mood_notes[music_mood]
        step_sec = 60.0 / bpm / 2.0
        step = 0
        while step * step_sec < timeline["totalDurationSec"]:
            note = melody[step % len(melody)]
            if note > 0:
                add_tone(music_track, step * step_sec, [midi_hz(note)], step_sec * 1.1, 0.22, sr)
            if step % 4 == 0:
                bn = bass[(step // 4) % len(bass)]
                add_tone(music_track, step * step_sec, [midi_hz(bn)], step_sec * 3.8, 0.16, sr)
            step += 1

    # Place each scene's voice clip at exact startFrame / fps sample boundary
    fade_samples = int(0.012 * sr)
    for idx, entry in enumerate(timeline["scenes"]):
        wav_path = scene_wavs[idx]
        if wav_path and wav_path.exists():
            seg, _ = read_wav_mono_f32(wav_path, sr)
            s0 = int(round((entry["startFrame"] / float(timeline["fps"])) * sr))
            n = min(len(seg), total_samples - s0)
            for j in range(max(0, n)):
                ramp = 1.0
                if j < fade_samples:
                    ramp = j / float(max(1, fade_samples))
                elif n - j < fade_samples:
                    ramp = (n - j) / float(max(1, fade_samples))
                voice_track[s0 + j] += seg[j] * voice_vol * ramp

        if sfx_vol > 0.01 and entry["sfxCue"] != "none":
            cue = entry["sfxCue"]
            t0 = entry["sfxAtSec"]
            if cue == "ding":
                add_tone(sfx_track, t0, [880.0, 1760.0], 0.45, 0.20, sr)
            elif cue == "sparkle":
                for k, f in enumerate([1046.5, 1318.5, 1567.9, 2093.0]):
                    add_tone(sfx_track, t0 + k * 0.055, [f], 0.28, 0.16, sr)
            elif cue == "latch":
                add_tone(sfx_track, t0, [980.0], 0.12, 0.18, sr)
                add_tone(sfx_track, t0 + 0.07, [1480.0], 0.14, 0.16, sr)
            elif cue == "thud":
                add_tone(sfx_track, t0, [95.0, 58.0], 0.28, 0.32, sr)
            elif cue == "boing":
                add_tone(sfx_track, t0, [260.0, 420.0], 0.36, 0.22, sr)
            elif cue == "footstep":
                for k in range(3):
                    add_tone(sfx_track, t0 + k * 0.22, [105.0 - k * 8.0], 0.08, 0.18, sr)
            elif cue == "birds":
                add_tone(sfx_track, t0, [2200.0, 2900.0], 0.15, 0.10, sr)
                add_tone(sfx_track, t0 + 0.22, [2400.0, 3100.0], 0.15, 0.10, sr)
            else:
                add_tone(sfx_track, t0, [440.0, 660.0], 0.14, 0.14, sr)

    # Smooth automatic voice ducking envelope on music bed
    env = [music_vol] * total_samples
    if ducking and music_vol > 0.01 and timeline["speechWindows"]:
        duck_level = music_vol * 0.28
        for win in timeline["speechWindows"]:
            i0 = max(0, int(round(win["startOffset"] * sr)))
            i1 = min(total_samples, int(round(win["endOffset"] * sr)))
            for j in range(i0, i1):
                env[j] = duck_level
        smooth_r = max(1, int(0.07 * sr))
        smoothed = env[:]
        running = sum(env[: min(len(env), smooth_r)])
        # Simple O(N) sliding window average
        win_len = smooth_r * 2 + 1
        prefix = [0.0] * (total_samples + 1)
        for i in range(total_samples):
            prefix[i + 1] = prefix[i] + env[i]
        for i in range(total_samples):
            lo = max(0, i - smooth_r)
            hi = min(total_samples, i + smooth_r + 1)
            smoothed[i] = (prefix[hi] - prefix[lo]) / float(hi - lo)
        env = smoothed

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
    print(f"[MIX] Wrote exact-length mixed soundtrack ({len(mixed) / sr:.3f}s) to {mixed_out}")


if __name__ == "__main__":
    asyncio.run(main())
