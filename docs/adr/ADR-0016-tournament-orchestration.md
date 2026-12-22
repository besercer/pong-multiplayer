# ADR-0016: Turnier-Orchestrierung auf dem RoomManager

**Status:** Accepted
**Datum:** 2026-07-30
**Kontext:** PONG-33 (#270)

## Kontext

Turniere brauchen: Anmeldung, Bracket, Match-Durchführung, Auto-Advance.
Die Match-Durchführung existiert bereits vollständig (GameRoom, 1v1,
server-autoritativ, Forfeit-Logik, ELO-Persistenz). Zwei Optionen:

1. **Eigener Turnier-Spielmodus** mit eigenem Raum-Typ — dupliziert
   Game-Loop/Netcode (genau die Divergenz, die ADR-0010 schon Bugs
   beschert hat, siehe #249).
2. **Orchestrierung über den RoomManager**: Ein TournamentManager erstellt
   pro Bracket-Match einen normalen 1v1-Raum und konsumiert dessen Ergebnis.

## Entscheidung

**Option 2.** Der TournamentManager hält aktive Turniere in-memory und
schreibt Zustandsänderungen synchron in die DB (Write-Through über
`Tournament`/`TournamentParticipant`/`TournamentMatch`).

Dafür nötige, minimale Erweiterungen am bestehenden Room-System:

- `GameRoomEvent.finished` trägt `winnerPlayerId` (vorher nur `roomId`) —
  der RoomManager kann damit einen Per-Room-Completion-Callback bedienen.
- `GameRoom` bekommt ein `suppressRematch`-Flag: Turnier-Räume überspringen
  das Rematch-Voting (das Bracket bestimmt das nächste Match).
- `RoomManager.onRoomFinished(roomId, cb)` registriert den Callback;
  er feuert genau einmal und wird beim Raum-Cleanup entsorgt.

## Konsequenzen

- **Kein Resume nach Server-Restart:** In-memory-Orchestrierung bedeutet,
  dass laufende Turniere einen Restart nicht überleben. Beim Boot werden
  DB-Turniere im Status OPEN/RUNNING als CANCELLED markiert. Für den
  aktuellen Maßstab (ein Server, kurze Turniere) akzeptiert; ein späteres
  Resume bräuchte Event-Sourcing des Brackets — die DB-Struktur hält das offen.
- Forfeit/Disconnect-Verhalten wird geerbt: Raum-Forfeit = Match-Ergebnis.
  No-Shows regelt der TournamentManager mit einem 60s-Readiness-Timeout
  (WALKOVER).
- ELO bleibt unangetastet: Turniermatches laufen durch `saveMatchResult`
  wie jedes 1v1.
