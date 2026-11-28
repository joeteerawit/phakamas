#!/bin/sh
# Generate the placeholder mp3 for every AudioClip of every registered Lesson with a Thai neural voice
# (edge-tts, Premwadee), read slowly and clearly. Spelling clips centre each part (ลอ, อิ, งอ, ลิง)
# in an equal 1.2 s slot, so the UI can highlight part i at i * duration / parts.
# src/lessons/audio-overrides.json fixes a clip's text, rate or voice (per part for spelling clips);
# edit it by hand or with the dev-only /admin/audio page.
# Clips that already have an mp3 are kept (Lessons share word clips); FORCE=1 regenerates them all,
# ONLY=<id> generates just that clip.
# shortcut: edge-tts calls Microsoft's online service and its terms for this use are unclear,
# replace with teacher recordings before launch (AUD-001).
# Usage (from apps/thai-spelling, needs edge-tts or uvx on PATH, node >= 23 and ffmpeg):
#   [FORCE=1] [ONLY=vocabulary/ling] sh scripts/gen-audio.sh
set -eu
if command -v edge-tts >/dev/null; then TTS=edge-tts
elif command -v uvx >/dev/null; then TTS="uvx edge-tts"
else echo "edge-tts (or uvx) is not on PATH" >&2; exit 1; fi
OUT=public/assets/audio
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# tts <tries> <text> <rate> <voice> <out.mp3>. The service sometimes returns no audio for valid
# text, so retry; a failed try already takes ~3 s, so the pause stays short.
tts() {
  n=$1
  shift
  while [ "$n" -gt 0 ]; do
    $TTS -v "$3" --rate="$2" --text="$1" --write-media "$4" </dev/null 2>/dev/null && return 0
    n=$((n - 1))
    sleep 1
  done
  return 1
}

# speak <text> <rate> <voice> <out.mp3>. Premwadee gives no audio below -25% most of the time (long
# lines like the intro never), so a slower clip that fails is spoken at -25% and slowed down here
# with atempo (keeps the pitch). ffmpeg's atempo stops at 0.5, so rates go down to -60%.
speak() {
  pct=${2%\%}
  pct=${pct#+}
  if [ "$pct" -lt -25 ]; then
    tts 3 "$@" && return 0
    if tts 10 "$1" -25% "$3" "$TMP/fast.mp3"; then
      ffmpeg -nostdin -loglevel error -y -i "$TMP/fast.mp3" -af "atempo=$(awk "BEGIN { print (100 + $pct) / 75 }")" "$4"
      return 0
    fi
  elif tts 15 "$@"; then
    return 0
  fi
  echo "no audio for: $1" >&2
  return 1
}

# Trim edge silence and add a short lead-in so a tap never clips the first sound.
TRIM='silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,adelay=150:all=1'

# id|rate|voice|text|parts (parts = text~rate~voice;... for spelling clips, empty otherwise), read
# from the Lesson data and the overrides, once per id (node >= 23 strips the TS types itself).
CLIPS=$(node --input-type=module -e "
import { readFileSync } from 'node:fs'
import { allLessons } from './src/lessons/index.ts'
import { clipCatalog, edgeRate, resolveClip } from './src/lessons/audio-clips.ts'
const overrides = JSON.parse(readFileSync('src/lessons/audio-overrides.json', 'utf8'))
const only = process.env.ONLY
for (const clip of clipCatalog(allLessons)) {
  if (only && clip.id !== only) continue
  const c = resolveClip(clip, overrides[clip.id])
  const parts = (c.parts ?? []).map((p) => [p.text, edgeRate(p.rate), p.voice].join('~')).join(';')
  console.log([c.id, edgeRate(c.rate), c.voice, c.text, parts].join('|'))
}
")
[ -n "$CLIPS" ] || { echo "no clip matches ONLY=${ONLY:-}" >&2; exit 1; }

echo "$CLIPS" | while IFS='|' read -r id rate voice text parts; do
  [ -n "${FORCE:-}${ONLY:-}" ] || [ ! -f "$OUT/$id.mp3" ] || continue
  mkdir -p "$OUT/$(dirname "$id")"
  if [ -n "$parts" ]; then
    list="$TMP/list.txt"
    : > "$list"
    i=0
    echo "$parts" | tr ';' '\n' | while IFS='~' read -r ptext prate pvoice; do
      speak "$ptext" "$prate" "$pvoice" "$TMP/part.mp3"
      ffmpeg -nostdin -loglevel error -y -i "$TMP/part.mp3" -af "$TRIM,apad=whole_dur=1.2" -ar 44100 -ac 1 "$TMP/part-$i.wav"
      echo "file '$TMP/part-$i.wav'" >> "$list"
      i=$((i + 1))
    done
    ffmpeg -nostdin -loglevel error -y -f concat -safe 0 -i "$list" -c copy "$TMP/clip.wav"
  else
    speak "$text" "$rate" "$voice" "$TMP/clip.mp3"
    ffmpeg -nostdin -loglevel error -y -i "$TMP/clip.mp3" -af "$TRIM,apad=pad_dur=0.2" -ar 44100 -ac 1 "$TMP/clip.wav"
  fi
  ffmpeg -nostdin -loglevel error -y -i "$TMP/clip.wav" -codec:a libmp3lame -q:a 4 "$OUT/$id.mp3"
  echo "$OUT/$id.mp3 <- $text" >&2
done
