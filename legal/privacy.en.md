---
title: Privacy Policy — Orbit
updated: {{UPDATED}}
---

# Privacy Policy — Orbit

_Last updated: {{UPDATED}}_

Orbit is a private, offline dating journal. This policy explains what the app
does and does not do with your information, in plain language.

## The short version

Everything you enter into Orbit — people, dates, ratings, notes — stays on
your device. Orbit has no account, no server and no analytics. We never
receive your journal, because the app never sends it anywhere.

On Android, the released app does not even have permission to use the
internet: the system would block any attempt to connect.

## Who is responsible

Orbit is published by {{OPERATOR_NAME}}, {{OPERATOR_ADDRESS}}
(“we”). For anything about this policy or your data, write to
**{{SUPPORT_EMAIL}}**.

## What Orbit stores, and where

Orbit stores data only on your device, in a local database:

- **People** you add: their name, where you met, their status and your notes.
- **Dates** you log: the day, the activity, your answers and ratings, notes
  and the resulting score.
- **Settings**: your preferences (questions, reminders, language, privacy
  options, passcode on or off).

Names, notes and your answers are encrypted (AES-256) before they are written
to the database. The key is kept in your device's secure keystore (Android
Keystore / iOS Keychain) and never leaves the device.

## Backups

- **Android:** Orbit opts out of Android's automatic backup. Your journal is
  not copied to your Google account.
- **iOS:** if you back up your iPhone (iCloud or a computer), that backup can
  include Orbit's encrypted database, like any other app's data. The backup is
  handled by Apple under Apple's terms; we have no access to it.

Orbit has no cloud copy of its own. If you lose your phone without a backup,
the journal is lost with it — make a copy with “Back up to a file”.

## Calendar (optional)

If you turn on “Read my calendar”, Orbit asks for permission to read your
device calendar and shows your events from yesterday and today, so you can
fill in a date with a tap. Events are read on the device, only when you open
that list, and are not stored unless you pick one — then only that event's day
and title become part of your entry. Orbit never writes to your calendar. You can turn
this off in Orbit or withdraw the permission in your phone's settings at any
time.

## Passcode, Face ID and fingerprint

If you turn on the passcode, Orbit stores a one-way hash of it (never the
digits) in the secure keystore, together with a count of wrong attempts that
slows down guessing. Face ID and fingerprint unlock are handled entirely by
your phone's operating system; Orbit only learns “yes” or “no” and never sees
biometric data.

While the lock is on, Orbit asks the system to block screenshots and to hide
its contents in the app switcher.

There is no account, so a forgotten passcode cannot be reset by us. The only
way back in is to erase the journal and start over; the app explains this
before you do it.

## Reminders

Reminders (the post-date nudge and the weekly reflection) are local
notifications scheduled on your device. They are not push notifications: no
token is created and nothing passes through a server. Their text never
includes names or notes.

## Backups

“Back up to a file” in Settings creates a file with your whole journal,
**encrypted with a password you choose** (scrypt and AES-256-GCM), and opens
your phone's share sheet so you can keep it where you like: Drive, email, a
computer. The password is never stored and never leaves your phone; we can't
recover it, and without it the backup can't be opened.

“Restore from backup” reads such a file on your phone and replaces the journal
there with it. Your passcode, biometric unlock and reminders stay as they are
on the phone you restore to.

## Exporting your data

“Export my data” in Settings creates a file with your whole journal and opens
your phone's share sheet. **This file is not encrypted.** Where it goes is your
choice — saving it, sending it, or deleting it is up to you. Orbit removes its
own temporary copy as soon as the share sheet closes.

## Writing to us

“Send feedback” in Settings, and “Send error details” on the screen Orbit
shows if something goes wrong, open **your own mail app** with a message to
{{SUPPORT_EMAIL}}. Nothing is sent until you press send there, and you can
read and edit everything first.

- Feedback starts empty: it contains only what you write.
- An error report is prefilled with the technical error message and where in
  the app's code it happened. It does not include your people, dates, ratings
  or notes.

If you write to us, we receive your email address and whatever your message
contains. We use it only to answer you (our legitimate interest in responding,
or your request itself), keep it no longer than needed for that, and delete it
on request.

## What Orbit does not do

- No account, no sign-in, no email collection inside the app.
- No analytics, no crash-reporting SDKs, no advertising, no tracking.
- No location access, no contacts, no photos.
- Nothing is sold or shared with anyone.

## Deleting your data

Settings → “Reset to empty state” permanently erases everything in the app.
Uninstalling Orbit does the same. There is no copy on our side to delete,
because we never had one.

## Your rights

Depending on where you live, you have rights under the EU General Data
Protection Regulation (GDPR) and the Swiss Federal Act on Data Protection
(FADP): to access, correct or delete personal data we hold about you, to
object to its use, and to complain to a data protection authority (in
Switzerland, the FDPIC; in the EU, the authority of your country). In
practice, the only personal data we can ever hold is an email you sent us —
everything else exists only on your device and is under your control there.

## Age

Orbit is meant for adults (18+) reflecting on their own dating life. It is not
directed at children.

## Changes to this policy

If this policy changes, the date at the top changes with it, and significant
changes are mentioned in the app's release notes.
