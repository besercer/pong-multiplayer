# ADR-0014: WS-Auth-Limitation im Dev-Setup (Cross-Host-Cookies)

**Status:** Accepted
**Datum:** 2026-07-29
**Kontext:** Sprint 19 Retro (Problem 1), #196, #234, #262

## Kontext

Im Dev-Setup laufen Next.js (`http://localhost:3000`) und der WebSocket-Server
(`ws://127.0.0.1:3001`, IPv4 erzwungen wegen Windows-IPv6-Konflikt, siehe
tech-notes) unter **verschiedenen Hostnamen**. Browser-Cookies sind
host-scoped (Ports sind egal, Hostnamen nicht): Cookies, die unter
`localhost` gesetzt wurden, werden an `127.0.0.1` **nicht** mitgesendet.

Konsequenz im Dev-Setup mit gemischten Hosts:

- Der WS-Server sieht beim Handshake keine `authjs.session-token`- oder
  `pong-anon-session`-Cookies → eingeloggte User verbinden als anonym,
  anonyme User bekamen pro Verbindung eine frische UUID.
- Volle E2E-Abdeckung für authentifizierte Game-Flows ist mit dieser
  Topologie nicht möglich (#196).

`#234` hat den anonymen Fall entschärft (Anon-Session wird vor dem
WS-Connect via API angelegt; öffnet man die App über `127.0.0.1:3000`,
stimmen die Hosts überein und alles funktioniert).

## Entscheidung

**Dokumentierte, akzeptierte Dev-Limitation — kein Fix.**

In Produktion existiert das Problem nicht: dort laufen HTTP und WS hinter
demselben Origin (ein Host, wss über denselben Hostnamen), Cookies erreichen
den WS-Server immer.

Verworfen wurden:

1. **Cookie-Forwarding-Proxy im Dev** — zusätzlicher Infrastruktur-Aufwand
   für ein rein lokales Problem.
2. **Session-Token als Query-Parameter** — Token landen in Logs/History;
   Sicherheitsrisiko nur für Dev-Komfort.
3. **Single-Port-Reverse-Proxy im Dev** — nginx/caddy als Dev-Abhängigkeit
   widerspricht dem "npm run dev reicht"-Prinzip.

## Konsequenzen

- Wer authentifizierte WS-Flows lokal testen will, öffnet die App über
  `http://127.0.0.1:3000` (gleicher Host wie der WS-Server).
- E2E-Tests, die eingeloggte Game-Flows brauchen, bleiben auf den
  anonymen Pfad beschränkt oder nutzen `127.0.0.1` als Base-URL.
- Die Limitation ist hier dokumentiert;
  bei einem späteren Wechsel auf Single-Origin-Dev (z. B. Next Custom
  Server) entfällt sie automatisch.
