# ADR-0015: Skill-Rating mit klassischem ELO (K=32)

**Status:** Accepted
**Datum:** 2026-07-29
**Kontext:** PONG-30 (#263)

## Kontext

Das Leaderboard sortiert bisher nach Wins/Win-Rate — das belohnt Vielspieler,
nicht Können. Ein Skill-Rating soll Matches vergleichbar machen. Kandidaten:
klassisches ELO, Glicko-2, TrueSkill.

## Entscheidung

**Klassisches ELO, K=32, Startwert 1200.** Gewertet werden nur
1v1-Matches zwischen zwei registrierten Spielern.

- `expected = 1 / (1 + 10^((opponent - own) / 400))`
- `delta = round(K * (score - expected))`, score ∈ {1, 0}
- Ratings leben in `PlayerRating` (userId + mode unique); `MatchPlayer`
  speichert `ratingBefore/ratingAfter` für die History.

**Warum nicht Glicko-2/TrueSkill:** Beide brauchen Rating-Deviation/Volatility
und Batch-Perioden — sinnvoll bei großen Spielerzahlen mit inaktiven Phasen.
Bei der aktuellen Spielerbasis liefert ELO praktisch dieselbe Ordnung bei einem
Bruchteil der Komplexität, und die `mode`-Spalte hält den Weg zu team-fähigen
Systemen offen (ADR-0012 hatte ELO-Matchmaking als "deferred" markiert —
dieses ADR führt das Rating ein, Matchmaking nutzt es weiterhin NICHT).

**Warum kein Rating für AI/2v2/Polygon:** AI-Matches sind nicht kompetitiv;
Team-/FFA-Rating braucht ein anderes Modell (Team-ELO/Plackett-Luce). Die
`mode`-Spalte in `PlayerRating` erlaubt spätere Erweiterung ohne Migration.

## Konsequenzen

- Anonyme Spieler bleiben ungewertet — Anreiz zur Registrierung.
- Forfeits zählen als normale Ergebnisse (einfach, missbrauchbar erst bei
  ELO-Matchmaking — das es nicht gibt).
- Rating-Updates laufen in derselben Transaktion wie das Match-Insert;
  ein Fehler rollt beides zurück (kein Match ohne Rating-Update und umgekehrt).
