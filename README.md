# 🚀 MMDP Space Quiz

Echtzeit-Quiz im Weltraum-Look für das Modul **Management-Methoden in der digitalen Produktion**.
Der Beamer zeigt Mission Control (QR-Code, Crew, Sternenkarte, Live-Ranking, Podium), alle anderen spielen am Handy.

## So läuft ein Spiel ab

1. **Beamer:** Die Hauptadresse öffnen (z.B. `https://mmdp-quiz.onrender.com`). Das ist der Host-Bildschirm.
2. **Handys/Tablets/Laptops:** QR-Code scannen → Name eingeben → Rakete bauen und Crew-Mitglied wählen (Bauingenieurin, Schweißtechniker, Cobot …) → „An Bord gehen“. Während gewartet wird, läuft auf dem Beamer die Raketenfabrik-Animation.
3. **Start:** Auf dem Beamer „🚀 Start“ drücken. Countdown, alle heben gleichzeitig ab.
4. Jede Crew spielt in ihrem eigenen Tempo. Richtig = Flug zum nächsten Planeten, schneller = mehr Punkte (1000 bis 500). Falsch oder Zeit abgelaufen = 0 Punkte.
5. **Reparatur-Runde:** Falsche Fragen kommen am Ende wieder, bis sie richtig sind (ohne Punkte). Wer in der Reparatur-Runde wieder falsch liegt, bekommt die richtige Antwort angezeigt.
6. Sind alle fertig, erscheint das **Podium** automatisch. Mit „Spiel beenden“ geht es jederzeit direkt zum Podium.
7. „🔄 Neues Spiel“ setzt alles zurück. Die Crews bleiben in der Lobby.

Tipps: Wer nicht mehr mitspielen will, tippt auf ⏻ oben rechts bzw. „Spiel verlassen“. Am PC kann man mit den Tasten 1–4 (bzw. W/F) antworten. Der Beamer-Bildschirm funktioniert auch auf iPad und im Hochformat (dann scrollbar). Fährt jemand mit der Maus über eine Rakete in der Lobby, erscheint ein ✕ zum Entfernen. Lädt ein Handy neu oder verliert kurz das Netz, geht es automatisch an derselben Stelle weiter.

## Fragen ändern

Alle Fragen stehen in **`questions.json`**. Auf GitHub die Datei anklicken → Stift-Symbol („Edit“) → ändern → „Commit changes“. Render startet danach automatisch neu (ca. 1–2 Minuten).

Multiple Choice (2–4 Antworten, `correct` = Nummer der richtigen Antwort, **gezählt ab 0**):

```json
{
  "type": "mc",
  "question": "Wofür steht OEE?",
  "answers": ["Overall Equipment Effectiveness", "B", "C", "D"],
  "correct": 0,
  "explanation": "Optional: wird nach der Antwort angezeigt."
}
```

Wahr/Falsch:

```json
{ "type": "tf", "question": "Kanban ist ein Pull-Prinzip.", "correct": true }
```

Optional pro Frage: `"seconds": 30` für eine eigene Zeit. Oben unter `settings` stehen Titel, Standardzeit (`secondsPerQuestion`) und Punkte.
Wichtig: Zwischen zwei Fragen steht ein Komma, nach der letzten nicht. Bei Unsicherheit den Inhalt bei [jsonlint.com](https://jsonlint.com) prüfen.

## Online stellen mit Render (kostenlos)

1. Auf [render.com](https://render.com) mit **„Sign in with GitHub“** anmelden.
2. Oben rechts **„New +“ → „Blueprint“** wählen.
3. Bei der Frage nach dem Repository **„Configure GitHub“ / „Connect account“** klicken und Render Zugriff auf das Repo `MMDP---Quiz` geben. Dann das Repo auswählen → **„Connect“**.
4. Render liest die Datei `render.yaml` und zeigt den Dienst `mmdp-quiz` (Plan: Free). Einen Namen für den Blueprint eingeben (beliebig) → **„Apply“** / **„Deploy Blueprint“**.
5. Warten, bis im Dashboard beim Dienst **„Live“** steht (2–4 Minuten). Oben steht die Adresse, z.B. `https://mmdp-quiz.onrender.com`. Diese Adresse am Beamer öffnen, fertig.

Falls „Blueprint“ nicht klappt: „New +“ → „Web Service“ → Repo wählen → Language **Node**, Build Command `npm install`, Start Command `npm start`, Instance Type **Free** → „Create Web Service“.

**Wichtig beim Gratis-Plan:** Nach 15 Minuten ohne Besucher schläft der Server ein. Der erste Aufruf dauert dann bis zu 1 Minute. Deshalb die Beamer-Seite **ein paar Minuten vor dem Quiz** öffnen.

**Optional – Host-PIN:** Damit niemand außer dir auf „Start“ drücken kann, in Render beim Dienst unter „Environment“ die Variable `HOST_PIN` mit einer Zahl anlegen. Der Beamer fragt dann einmal nach dieser PIN.

## Lokal testen (für Technik-Interessierte)

```bash
npm install
npm start
```

Dann `http://localhost:3000` (Beamer) und `http://localhost:3000/play` (Handy) öffnen. Mit mehreren Browser-Tabs kann man mehrere Spieler simulieren.
