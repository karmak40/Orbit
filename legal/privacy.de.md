---
title: Datenschutzerklärung — Orbit
updated: {{UPDATED}}
---

# Datenschutzerklärung — Orbit

_Zuletzt aktualisiert: {{UPDATED}}_

Orbit ist ein privates Offline-Tagebuch für deine Dates. Hier steht in
einfachen Worten, was die App mit deinen Informationen macht – und was nicht.

## Kurz gesagt

Alles, was du in Orbit einträgst – Personen, Dates, Bewertungen, Notizen –,
bleibt auf deinem Gerät. Orbit hat kein Konto, keinen Server und keine
Analyse-Tools. Wir erhalten dein Tagebuch nie, weil die App es nirgendwohin
sendet.

Unter Android hat die veröffentlichte App nicht einmal die Berechtigung, das
Internet zu nutzen: Das System würde jeden Verbindungsversuch blockieren.

## Verantwortlich

Orbit wird von {{OPERATOR_NAME}}, {{OPERATOR_ADDRESS}} („wir“) herausgegeben.
Bei Fragen zu dieser Erklärung oder zu deinen Daten schreib an
**{{SUPPORT_EMAIL}}**.

## Was Orbit speichert und wo

Orbit speichert Daten ausschließlich auf deinem Gerät, in einer lokalen
Datenbank:

- **Personen**, die du anlegst: Name, wo ihr euch kennengelernt habt, Status
  und deine Notizen.
- **Dates**, die du einträgst: Tag, Aktivität, deine Antworten und
  Bewertungen, Notizen und der daraus berechnete Score.
- **Einstellungen**: deine Vorlieben (Fragen, Erinnerungen, Sprache,
  Datenschutzoptionen, Code an oder aus).

Namen, Notizen und deine Antworten werden verschlüsselt (AES-256), bevor sie
in die Datenbank geschrieben werden. Der Schlüssel liegt im sicheren
Schlüsselspeicher deines Geräts (Android Keystore / iOS-Schlüsselbund) und
verlässt das Gerät nie.

## Backups

- **Android:** Orbit ist von der automatischen Android-Sicherung
  ausgenommen. Dein Tagebuch wird nicht in dein Google-Konto kopiert.
- **iOS:** Wenn du dein iPhone sicherst (iCloud oder Computer), kann diese
  Sicherung die verschlüsselte Datenbank von Orbit enthalten, wie die Daten
  jeder anderen App. Die Sicherung erfolgt durch Apple nach Apples
  Bedingungen; wir haben keinen Zugriff darauf.

Orbit hat keine eigene Cloud-Kopie. Verlierst du dein Telefon ohne Backup,
ist auch das Tagebuch weg – erstelle eine Kopie mit „In Datei sichern“.

## Kalender (optional)

Wenn du „Meinen Kalender lesen“ einschaltest, fragt Orbit nach der Berechtigung,
deinen Gerätekalender zu lesen, und zeigt deine Termine von gestern und heute,
damit du ein Date mit einem Tipp ausfüllen kannst. Die Termine werden auf dem
Gerät gelesen, nur wenn du diese Liste öffnest, und nicht gespeichert, außer
du wählst einen aus – dann werden nur Tag und Titel dieses Termins Teil deines
Eintrags. Orbit schreibt nie in deinen Kalender. Du kannst das jederzeit in
Orbit ausschalten oder die Berechtigung in den Einstellungen deines Telefons
entziehen.

## Code, Face ID und Fingerabdruck

Wenn du den Code einschaltest, speichert Orbit einen Einweg-Hash davon (nie
die Ziffern) im sicheren Schlüsselspeicher, zusammen mit einem Zähler für
Fehlversuche, der das Erraten bremst. Face ID und Fingerabdruck werden
vollständig vom Betriebssystem deines Telefons verarbeitet; Orbit erfährt nur
„ja“ oder „nein“ und sieht nie biometrische Daten.

Solange die Sperre aktiv ist, bittet Orbit das System, Screenshots zu
blockieren und den Inhalt im App-Umschalter zu verbergen.

Es gibt kein Konto, daher können wir einen vergessenen Code nicht
zurücksetzen. Der einzige Weg zurück ist, das Tagebuch zu löschen und neu
anzufangen; die App erklärt das, bevor du es tust.

## Erinnerungen

Erinnerungen („Nach-Date-Erinnerung“ und „Wochenrückblick“) sind lokale
Benachrichtigungen, die auf deinem Gerät geplant werden. Es sind keine
Push-Benachrichtigungen: Es wird kein Token erzeugt, nichts läuft über einen
Server. Ihr Text enthält nie Namen oder Notizen.

## Sicherungen

„In Datei sichern“ in den Einstellungen erstellt eine Datei mit deinem ganzen
Tagebuch, **verschlüsselt mit einem Passwort deiner Wahl** (scrypt und
AES-256-GCM), und öffnet das Teilen-Menü, damit du sie aufbewahren kannst, wo
du willst: Drive, E-Mail, Computer. Das Passwort wird nie gespeichert und
verlässt dein Telefon nie; wir können es nicht wiederherstellen, und ohne es
lässt sich die Sicherung nicht öffnen.

„Aus Sicherung wiederherstellen“ liest eine solche Datei auf deinem Telefon und
ersetzt das Tagebuch dort durch sie. Code, biometrische Entsperrung und
Erinnerungen bleiben auf dem Telefon, auf dem du wiederherstellst, wie sie sind.

## Deine Daten exportieren

„Meine Daten exportieren“ in den Einstellungen erstellt eine Datei mit deinem
ganzen Tagebuch und öffnet das Teilen-Menü deines Telefons. **Diese Datei ist
nicht verschlüsselt.** Wohin sie geht, entscheidest du – speichern, senden
oder löschen liegt bei dir. Orbit entfernt seine eigene temporäre Kopie,
sobald das Teilen-Menü geschlossen wird.

## Uns schreiben

„Feedback senden“ in den Einstellungen und „Fehlerdetails senden“ auf dem
Bildschirm, den Orbit bei einem Problem zeigt, öffnen **deine eigene
Mail-App** mit einer Nachricht an {{SUPPORT_EMAIL}}. Gesendet wird erst, wenn
du dort auf Senden tippst, und du kannst vorher alles lesen und ändern.

- Feedback beginnt leer: Es enthält nur, was du schreibst.
- Ein Fehlerbericht ist mit der technischen Fehlermeldung und der Stelle im
  Code der App vorausgefüllt. Er enthält keine Personen, Dates, Bewertungen
  oder Notizen.

Wenn du uns schreibst, erhalten wir deine E-Mail-Adresse und den Inhalt deiner
Nachricht. Wir nutzen sie nur, um dir zu antworten (unser berechtigtes
Interesse an einer Antwort bzw. deine Anfrage selbst), bewahren sie nicht
länger als dafür nötig auf und löschen sie auf Wunsch.

## Was Orbit nicht tut

- Kein Konto, keine Anmeldung, keine Erfassung von E-Mail-Adressen in der App.
- Keine Analyse, keine Crash-Reporting-SDKs, keine Werbung, kein Tracking.
- Kein Zugriff auf Standort, Kontakte oder Fotos.
- Nichts wird verkauft oder mit anderen geteilt.

## Deine Daten löschen

Einstellungen → „Auf leeren Zustand zurücksetzen“ löscht dauerhaft alles in der App.
Deinstallieren hat dieselbe Wirkung. Bei uns gibt es keine Kopie zu löschen,
weil wir nie eine hatten.

## Deine Rechte

Je nachdem, wo du lebst, hast du Rechte nach der EU-Datenschutz-Grundverordnung
(DSGVO) und dem Schweizer Datenschutzgesetz (DSG): Auskunft, Berichtigung oder
Löschung personenbezogener Daten, die wir über dich haben, Widerspruch gegen
ihre Nutzung sowie Beschwerde bei einer Datenschutzbehörde (in der Schweiz beim
EDÖB, in der EU bei der Behörde deines Landes). Praktisch können wir als
personenbezogene Daten höchstens eine E-Mail haben, die du uns geschickt hast –
alles andere existiert nur auf deinem Gerät und steht dort unter deiner
Kontrolle.

## Alter

Orbit ist für Erwachsene (18+) gedacht, die über ihr eigenes Dating-Leben
nachdenken. Es richtet sich nicht an Kinder.

## Änderungen

Wenn sich diese Erklärung ändert, ändert sich das Datum oben, und wesentliche
Änderungen werden in den Versionshinweisen der App erwähnt.
