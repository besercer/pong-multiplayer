# ADR-0009: Procedural Audio via Web Audio API (No Audio Files)

**Status:** Accepted
**Date:** 2026-02-25 (Sprint 9/11)
**Deciders:** Project Lead, Audio Engineer
**Scope:** Epic #64 (Neon Arcade Redesign), Audio System

## Context

The game needs sound effects (paddle hits, wall bounces, scoring, UI clicks) and background music. Traditional approaches use pre-recorded audio files (WAV/OGG/MP3). We considered:

- Audio files add to bundle size and require hosting/CDN
- Different themes need different sound palettes
- Anti-fatigue requires sound variation (pitch, timing, volume)
- The game's retro aesthetic suits synthesized sounds

## Decision

**Generate all audio procedurally using Web Audio API.** No audio files in the repository.

- `OscillatorNode` + `GainNode` for SFX (sine, square, sawtooth waveforms)
- Frequency/duration parameters per sound event
- Per-theme sound palettes (different waveforms and frequencies)
- Anti-fatigue: random pitch variation (±50 cents), volume variation (±3dB)
- Single global `AudioContext`, created on first user gesture (click/touch/keydown)
- Tab visibility API: suspend on hidden, resume on visible
- Volume controls: master, SFX, music (stored in localStorage)

## Consequences

- **Positive:** Zero audio bundle size — no files to load, cache, or preload
- **Positive:** Infinite variation — no "machine gun effect" from repeated samples
- **Positive:** Theme-adaptive — change sound palette by changing oscillator parameters
- **Negative:** Limited sonic fidelity — synthesized sounds can't match recorded instruments
- **Negative:** Browser inconsistencies — Safari has stricter autoplay policies
- **Negative:** Complex code — procedural audio logic is harder to author than dropping in WAV files

## Alternatives Considered

1. **Pre-recorded audio files (OGG/MP3)** — rejected: bundle size, hosting complexity, limited variation
2. **Hybrid (procedural SFX + streamed music)** — possible future extension if music quality needs improvement
3. **Tone.js library** — rejected: adds 150KB+ dependency for features we don't need
