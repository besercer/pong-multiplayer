# ADR-0017: Replays als Server-Snapshot-Aufzeichnung

**Status:** Accepted
**Datum:** 2026-07-30
**Kontext:** PONG-34 (#271)

## Kontext

Replays brauchen eine Aufzeichnung des Spielverlaufs. Zwei Ansätze:

1. **Input-Replay:** Inputs speichern, Simulation deterministisch
   nachrechnen — minimaler Speicher, aber erfordert vollständig
   deterministische Physik. Unsere Physik nutzt `Math.random` (Serve-Winkel,
   Power-Up-Spawns/-Typen) — Determinisierung wäre ein invasiver Umbau
   mit Risiko für das Live-Gameplay.
2. **Snapshot-Replay:** Server-`GameState` periodisch aufzeichnen und
   abspielen — mehr Speicher, dafür trivial korrekt.

## Entscheidung

**Snapshot-Replay, 10 Hz** (jeder 6. Tick bei 60 Hz), nur Rect-Modi:

- Puffer im `GameRoom`, Cap 5.000 Snapshots (~8:20 min) — danach stoppt
  die Aufzeichnung (Log-Hinweis), das Match bleibt spielbar.
- Bei Match-Ende (nach erfolgreichem `saveMatchResult`) wird der Puffer
  als gzip-JSON in `Replay` persistiert (`matchId` unique, `version` für
  spätere Format-Änderungen, `sizeBytes` für Monitoring).
- **Retention beim Schreiben:** Vor jedem Insert werden Replays älter als
  30 Tage gelöscht — keine Cron-Infrastruktur nötig, Storage bleibt
  durch Cap × Spielaufkommen begrenzt (~50–150 KB/Match).
- Playback interpoliert client-seitig zwischen Snapshots (10 Hz → 60 fps),
  wiederverwendet `game-canvas-renderer` + Theme-Renderer, die ohnehin
  aus einem `GameState` zeichnen.

**Polygon ausgenommen:** eigener State-/Renderer-Pfad; ohne konkreten
Bedarf keine zweite Aufzeichnungs-Pipeline (ADR-0010-Logik).

## Konsequenzen

- Replays sind visuell identisch zum Serverspiel, aber auf 10 Hz
  quantisiert — für Pong-Ballistik mit Interpolation visuell unauffällig.
- Fehler beim Replay-Speichern sind nicht fatal (Log + Match bleibt
  gespeichert); ein fehlendes Replay zeigt die UI freundlich an.
- Format-Migrationen laufen über das `version`-Feld (alte Replays werden
  bei Inkompatibilität einfach nicht mehr angeboten).
