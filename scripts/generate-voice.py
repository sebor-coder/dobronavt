#!/usr/bin/env python3
"""
Generate Russian voiceover MP3 files for Dobronavt (ORBI-7).
Supports:
  --provider gtts  (default — fast, rock-solid HTTP Russian MP3s via Google TTS)
  --provider edge  (optional — Microsoft Edge neural TTS ru-RU-DmitryNeural, rate=+6%, pitch=+10Hz)

Reads all Orbi scripts from src/data/orbiScripts/index.ts, extra navigation hints,
and all 16 celestial cards (12 basic + 4 deep) from src/data/celestial/*.ts.
Caches by SHA-256 hash so re-runs only regenerate changed lines.
Outputs MP3 files to public/audio/orbi/ and src/data/orbiVoiceManifest.ts.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORBI_SCRIPTS_PATH = ROOT / "src" / "data" / "orbiScripts" / "index.ts"
CELESTIAL_DIR = ROOT / "src" / "data" / "celestial"
OUT_AUDIO_DIR = ROOT / "public" / "audio" / "orbi"
MANIFEST_TS_PATH = ROOT / "src" / "data" / "orbiVoiceManifest.ts"
CACHE_JSON_PATH = OUT_AUDIO_DIR / ".voice-cache.json"

EDGE_VOICE = "ru-RU-DmitryNeural"
EDGE_RATE = "+20%"
EDGE_PITCH = "+8Hz"
DEFAULT_SPEED = 1.20

EXTRA_LINES: dict[str, str] = {
    "map_rotate_hint": "Крути космос пальцем во все стороны и нажми на любую планету!",
    "cutaway_hint": "Смотри, что внутри! Нажимай на слои справа — каждый подсветится!",
    "inspect_hint": "Нажми «Разрезать» справа, чтобы заглянуть внутрь, или кнопку опыта внизу!",
}


def clean_text_for_tts(text: str) -> str:
    """Safe natural Russian fallback without awkward name splicing (docs/05 §1.2)."""
    t = text.replace("{captainName}", "")
    t = t.replace("[Имя]", "")
    t = t.replace("{droidName}", "Орби")
    t = t.replace("«", "").replace("»", "")
    t = t.replace("—", ", ")
    t = t.replace("−", "минус ")
    t = t.replace("°C", " градусов")
    t = t.replace("км/ч", "километров в час")
    t = t.replace("≈", "примерно ")
    t = re.sub(r"\s+,", ",", t)
    t = re.sub(r",\s*,", ",", t)
    t = re.sub(r"\s+!", "!", t)
    t = re.sub(r"\s+\?", "?", t)
    t = re.sub(r"\s+\.", ".", t)
    t = re.sub(r",\s*!", "!", t)
    t = re.sub(r",\s*\?", "?", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    return t


def parse_orbi_scripts() -> dict[str, str]:
    src = ORBI_SCRIPTS_PATH.read_text(encoding="utf-8")
    pattern = re.compile(
        r"id:\s*'([^']+)'\s*,\s*mood:\s*'[^']+'\s*,\s*text:\s*'((?:\\'|[^'])+)'",
        re.DOTALL,
    )
    out: dict[str, str] = {}
    for m in pattern.finditer(src):
        key, raw = m.group(1), m.group(2).replace("\\'", "'")
        out[key] = clean_text_for_tts(raw)
    return out


def parse_celestial_cards() -> dict[str, str]:
    out: dict[str, str] = {}
    for path in sorted(CELESTIAL_DIR.glob("*.ts")):
        if path.name == "index.ts":
            continue
        src = path.read_text(encoding="utf-8")
        # Body ID for matching orbiHook key (earth-iss -> earth_hook)
        body_m = re.search(r"id:\s*'([a-z0-9-]+)'", src)
        if body_m:
            body_id = body_m.group(1)
            hook_key = f"{body_id.replace('-iss', '')}_hook"
            hook_m = re.search(r"orbiHook:\s*'((?:\\'|[^'])+)'", src, re.DOTALL)
            if hook_m:
                out[hook_key] = clean_text_for_tts(hook_m.group(1).replace("\\'", "'"))

        # Cutaway layer descriptions (layer_<layer.id>)
        for m in re.finditer(
            r"id:\s*'([a-z0-9_]+)'\s*,\s*name:\s*'([^']+)'\s*,\s*outerRatio:[^}]*?summary:\s*'((?:\\'|[^'])+)'",
            src,
            re.DOTALL,
        ):
            layer_id, layer_name, layer_summary = (
                m.group(1),
                m.group(2).replace("\\'", "'"),
                m.group(3).replace("\\'", "'"),
            )
            out[f"layer_{layer_id}"] = clean_text_for_tts(f"{layer_name}. {layer_summary}")

        for m in re.finditer(
            r"id:\s*'([a-z0-9-]+_f\d+)'\s*,\s*title:\s*'([^']+)'\s*,\s*text:\s*'((?:\\'|[^'])+)'",
            src,
            re.DOTALL,
        ):
            out[m.group(1)] = clean_text_for_tts(f"{m.group(2)}. {m.group(3).replace(chr(92) + chr(39), chr(39))}")
        for m in re.finditer(
            r"id:\s*'([a-z0-9-]+_deep)'\s*,\s*title:\s*'([^']+)'\s*,\s*text:\s*'((?:\\'|[^'])+)'",
            src,
            re.DOTALL,
        ):
            out[m.group(1)] = clean_text_for_tts(f"{m.group(2)}. {m.group(3).replace(chr(92) + chr(39), chr(39))}")
    return out


def safe_filename(key: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]", "_", key) + ".mp3"


def split_into_chunks(text: str, max_chars: int = 160) -> list[str]:
    if len(text) <= max_chars:
        return [text]
    sentences = re.split(r"(?<=[.!?…])\s+", text.strip())
    chunks: list[str] = []
    cur = ""
    for s in sentences:
        if not s:
            continue
        parts = re.split(r"(?<=[,;:])\s+", s) if len(s) > max_chars else [s]
        for part in parts:
            if not cur:
                cur = part
            elif len(cur) + 1 + len(part) <= max_chars:
                cur = f"{cur} {part}"
            else:
                chunks.append(cur)
                cur = part
    if cur:
        chunks.append(cur)
    return chunks


def fetch_gtts_chunk(chunk: str) -> bytes:
    params = urllib.parse.urlencode({"ie": "UTF-8", "q": chunk, "tl": "ru", "client": "tw-ob"})
    url = f"https://translate.google.com/translate_tts?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()
                if len(data) > 1000:
                    return data
                raise RuntimeError("Empty gTTS chunk")
        except Exception as exc:
            if attempt == 3:
                raise RuntimeError(f"gTTS failed: {exc}") from exc
            time.sleep(1.0 * (attempt + 1))
    raise RuntimeError("Unexpected gTTS failure")


async def synth_edge_chunk(chunk: str) -> bytes:
    import edge_tts

    for attempt in range(5):
        try:
            await asyncio.sleep(0.3 if attempt == 0 else 1.5 * attempt)
            communicate = edge_tts.Communicate(chunk, EDGE_VOICE, rate=EDGE_RATE, pitch=EDGE_PITCH)
            buf = bytearray()
            async for msg in communicate.stream():
                if msg["type"] == "audio":
                    buf.extend(msg["data"])
            if len(buf) > 500:
                return bytes(buf)
            raise RuntimeError("Empty edge chunk")
        except Exception as exc:
            if attempt == 4:
                raise RuntimeError(f"edge-tts failed: {exc}") from exc
            await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError("Unexpected edge-tts failure")


def write_manifest(entries: list[tuple[str, str]]) -> None:
    manifest_lines = [
        f"  '{key}': 'audio/orbi/{fname}',"
        for key, fname in sorted(entries, key=lambda x: x[0])
    ]
    ts_content = (
        "// Auto-generated by scripts/generate-voice.py — do not edit manually.\n"
        "// Paths intentionally omit a leading slash so import.meta.env.BASE_URL works on GitHub Pages.\n"
        "export const ORBI_VOICE_FILES: Record<string, string> = {\n"
        + "\n".join(manifest_lines)
        + "\n};\n"
    )
    MANIFEST_TS_PATH.write_text(ts_content, encoding="utf-8")


def get_ffmpeg_bin() -> str | None:
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        return ffmpeg_bin
    try:
        import imageio_ffmpeg  # type: ignore[import-untyped]
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return None


def apply_atempo(mp3_bytes: bytes, speed: float, ffmpeg_bin: str | None) -> bytes:
    if not ffmpeg_bin or abs(speed - 1.0) < 0.02:
        return mp3_bytes
    with tempfile.TemporaryDirectory() as tmpdir:
        in_p = Path(tmpdir) / "in.mp3"
        out_p = Path(tmpdir) / "out.mp3"
        in_p.write_bytes(mp3_bytes)
        subprocess.run(
            [
                ffmpeg_bin,
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(in_p),
                "-filter:a",
                f"atempo={speed:.2f}",
                "-codec:a",
                "libmp3lame",
                "-q:a",
                "4",
                str(out_p),
            ],
            check=True,
        )
        return out_p.read_bytes()


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--provider", choices=["edge", "gtts", "auto"], default="auto")
    parser.add_argument("--speed", type=float, default=DEFAULT_SPEED)
    args = parser.parse_args()

    rate_pct = max(-20, min(50, round((args.speed - 1.0) * 100)))
    global EDGE_RATE
    EDGE_RATE = f"{rate_pct:+d}%"

    ffmpeg_bin = get_ffmpeg_bin()

    OUT_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    cache: dict[str, str] = {}
    if CACHE_JSON_PATH.exists():
        try:
            cache = json.loads(CACHE_JSON_PATH.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    lines: dict[str, str] = {}
    lines.update(parse_orbi_scripts())
    lines.update(EXTRA_LINES)
    lines.update(parse_celestial_cards())

    # Determine active provider for auto mode
    active_provider = args.provider
    if active_provider == "auto":
        try:
            test_bytes = await synth_edge_chunk("Привет")
            active_provider = "edge" if len(test_bytes) > 500 else "gtts"
        except Exception:
            active_provider = "gtts"
            print("ℹ️ edge-tts unavailable, falling back to gTTS + ffmpeg atempo.")

    print(f"Ensuring {len(lines)} fast Russian voice MP3 files via provider={active_provider}, speed={args.speed:.2f}x (edge rate={EDGE_RATE})...")

    entries: list[tuple[str, str]] = []
    generated = 0
    for key, text in sorted(lines.items()):
        fname = safe_filename(key)
        out_path = OUT_AUDIO_DIR / fname
        sig = f"{active_provider}|spd={args.speed:.2f}|{EDGE_VOICE if active_provider == 'edge' else 'ru-google'}|{text}"
        digest = hashlib.sha256(sig.encode("utf-8")).hexdigest()[:16]

        if cache.get(key) == digest and out_path.exists() and out_path.stat().st_size > 1500:
            entries.append((key, fname))
            continue

        max_chars = 155 if active_provider == "gtts" else 220
        chunks = split_into_chunks(text, max_chars=max_chars)

        async def synth_one(ch: str) -> bytes:
            if active_provider == "edge":
                return await synth_edge_chunk(ch)
            data = fetch_gtts_chunk(ch)
            time.sleep(0.06)
            return data

        if len(chunks) == 1:
            raw = await synth_one(chunks[0])
            if active_provider == "gtts":
                raw = apply_atempo(raw, args.speed, ffmpeg_bin)
            out_path.write_bytes(raw)
        elif ffmpeg_bin:
            with tempfile.TemporaryDirectory() as tmpdir:
                tmp_path = Path(tmpdir)
                part_paths: list[Path] = []
                for idx, ch in enumerate(chunks):
                    part = tmp_path / f"part_{idx}.mp3"
                    part.write_bytes(await synth_one(ch))
                    part_paths.append(part)
                list_file = tmp_path / "concat.txt"
                list_file.write_text(
                    "\n".join(f"file '{p.as_posix()}'" for p in part_paths),
                    encoding="utf-8",
                )
                merged = tmp_path / "merged.mp3"
                subprocess.run(
                    [
                        ffmpeg_bin,
                        "-y",
                        "-loglevel",
                        "error",
                        "-f",
                        "concat",
                        "-safe",
                        "0",
                        "-i",
                        str(list_file),
                        "-c",
                        "copy",
                        str(merged),
                    ],
                    check=True,
                )
                final_bytes = merged.read_bytes()
                if active_provider == "gtts":
                    final_bytes = apply_atempo(final_bytes, args.speed, ffmpeg_bin)
                out_path.write_bytes(final_bytes)
        else:
            raw = await synth_one(text)
            out_path.write_bytes(raw)

        cache[key] = digest
        generated += 1
        entries.append((key, fname))
        CACHE_JSON_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"  ✓ {key} ({out_path.stat().st_size // 1024} KB, {len(chunks)} ch)")

    write_manifest(entries)
    total_bytes = sum((OUT_AUDIO_DIR / fname).stat().st_size for _, fname in entries)
    print(f"\n✅ Voiceover ready: {len(entries)} files ({generated} generated, {len(entries) - generated} cached). Total: {total_bytes / 1024 / 1024:.2f} MB")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except Exception as e:
        print(f"❌ Voiceover generation error: {e}", file=sys.stderr)
        sys.exit(1)
