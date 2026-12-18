# Transparenz: Welche Daten Privlabel Germany speichert

Dieser Quellcode ist öffentlich, damit jede und jeder nachprüfen kann, was mit den Daten einer Bestellung passiert.
Zu jeder Aussage steht die Stelle im Code, an der man es nachlesen kann.

## Kurz gesagt

- **Kein Kundenkonto, kein Tracking, keine Werbung, keine Analyse-Dienste.** Es werden keine Skripte von Dritten
  geladen; Schriften und Bilder kommen vom eigenen Server.
- **Nur anonyme Zugriffszahlen:** Summen pro Seite und Stunde, ohne IP, Cookie oder Kennung (siehe unten).
- **Kunden bekommen keine Cookies.** Das einzige Cookie ist die Anmeldung im Admin-Bereich (`src/lib/adminAuth.ts`).
- **Gespeichert wird nur, was für den Versand nötig ist, und nur so lange, bis das Label da ist:** spätestens 14 Tage
  nach Bereitstellung des Labels wird alles automatisch gelöscht, unbezahlte Bestellungen nach 7 Tagen
  (`src/lib/retentionRules.ts`, `src/lib/retention.ts`).
- **Jede Bestellung kann vom Kunden selbst vollständig gelöscht werden**, ohne Begründung und ohne Rückfrage
  (Knopf „Bestellung löschen“ auf der Bestellseite, `src/lib/deleteOrder.ts`).

## Was zu einer Bestellung gespeichert wird

Datenmodell: `prisma/schema.prisma`, Modell `Order`.

| Daten | Warum | Pflicht? |
|---|---|---|
| Produkt und Preis | Bestellung und Abrechnung | ja |
| Empfänger (Name, Adresse bzw. Packstation und Postnummer) | steht auf dem Label, geht an DHL | ja |
| Eigener Absender | nur wenn der Kunde einen angibt, steht dann auf dem Label | nein |
| E-Mail-Adresse | nur wenn angegeben: Benachrichtigungen (siehe unten) | nein |
| Zahlart und Zahlungsreferenz (z. B. PayPal-Order-ID) | Zuordnung der Zahlung | ja |
| Sendungsnummer und Label-Datei | damit der Kunde das Label herunterladen kann | ja |
| Bestellprotokoll (`OrderEvent`) | Ablauf: angelegt, bezahlt, Label erstellt … – ohne Adressen | ja |
| Support-Anfragen | nur wenn der Kunde schreibt | nein |

Nicht gespeichert werden u. a.: IP-Adressen zu Bestellungen, Browser-Daten, Zahlungsdaten wie Kartennummern
(die gibt der Kunde direkt bei PayPal bzw. Stripe ein), Passwörter von Kunden (es gibt keine Kundenkonten).

Der Zugang zur Bestellung ist ein zufälliger, nicht erratbarer Link (24 Byte, `src/app/actions.ts`). Wer den Link
hat, kann die Bestellung sehen und löschen; deshalb wird er nirgendwohin mitgeschickt
(`Referrer-Policy: no-referrer` in `next.config.ts`) und von Suchmaschinen nicht erfasst (`noindex`).

## Löschen

`src/lib/deleteOrder.ts` entfernt auf Knopfdruck (oder automatisch, siehe unten):

- die Bestellung mit allen Feldern aus der Tabelle oben,
- das komplette Bestellprotokoll,
- alle Support-Anfragen und Nachrichten zu dieser Bestellung,
- die Label-Datei,
- die Zuordnung in einem Sammelauftrag.

Es bleibt keine Kopie und kein „anonymisierter Beleg“ zurück. Sammel-PDFs von DHL, auf denen mehrere Labels stehen,
werden gelöscht, sobald der Sammelauftrag abgeschlossen ist (`src/lib/batches.ts`). In SQLite wird zusätzlich
`secure_delete` verwendet, damit gelöschte Daten nicht in freien Bereichen der Datei lesbar bleiben.

### Automatische Löschung

Unabhängig davon, ob der Kunde selbst löscht, prüft der Server stündlich (`src/lib/retention.ts`) und löscht
vollständig wie oben:

| Bestellung | wird gelöscht |
|---|---|
| Label bereitgestellt | 14 Tage nach Bereitstellung des Labels (wird es ersetzt, ab dem neuen Label) |
| nie bezahlt | 7 Tage nach der Bestellung |
| storniert | 14 Tage nach der Stornierung |
| bezahlt, Label noch offen oder fehlgeschlagen | nicht automatisch: Der Kunde hat bezahlt und bekommt sein Label |
| Support-Anfrage ohne Bestellung | 30 Tage nach der letzten Nachricht |

Läuft zu einer Bestellung gerade eine Support-Anfrage (Nachricht jünger als 7 Tage), wartet die Löschung, bis sie
7 Tage ruht. Das Löschdatum steht auf der Bestellseite und in der E-Mail „Label ist fertig“. Im Admin-Protokoll steht
danach nur die Anzahl der gelöschten Bestellungen, keine IDs.

Nicht in der Hand dieses Shops liegen Daten, die bereits bei Dritten sind (siehe nächster Abschnitt), z. B. das
gekaufte Label bei DHL oder die Zahlung bei PayPal.

## Was an wen geht

| Empfänger | Welche Daten | Code |
|---|---|---|
| DHL / Deutsche Post | Empfänger, Absender (Standard: unsere Firma), Produkt – nötig für das Label | `src/lib/dhlCsv.ts` |
| PayPal | nur Betrag und Bestell-ID; keine Adresse, keine E-Mail | `src/lib/payments/paypal.ts` |
| BTCPay Server (selbst betrieben) | nur Betrag und Bestell-ID | `src/lib/payments/btcpay.ts` |
| Stripe (Karte, Apple Pay, Google Pay) | Betrag, Bestell-ID, Produktname; die E-Mail nur, wenn du sie bei der Bestellung angegeben hast. Auf der Zahlseite von Stripe fragt Stripe selbst nach einer E-Mail-Adresse und den Kartendaten; beides sehen wir nicht und speichern es nicht | `src/lib/payments/stripe.ts` |
| E-Mail-Anbieter (SMTP) | E-Mail-Adresse und Inhalt der Benachrichtigung, nur wenn der Kunde eine E-Mail angegeben hat | `src/lib/mail.ts` |

## E-Mails

Nur wenn der Kunde eine E-Mail-Adresse angibt (`src/lib/notify.ts`, `src/lib/reminders.ts`):
Zahlung eingegangen, Label fertig, Antwort vom Support und einmalig eine Zahlungserinnerung, falls nach einigen
Minuten noch nicht bezahlt wurde. Name und Adresse stehen in keiner Mail. Mails an den Betreiber enthalten nur
Produkt, Preis und einen Link in den Admin-Bereich, keine Kundendaten. Fehlermeldungen von Mailservern werden vor dem
Protokollieren um E-Mail-Adressen bereinigt.

## Was der Server kurzzeitig im Speicher hat

Zum Schutz vor Missbrauch (Passwort-Raten, Massenbestellungen) zählt der Server Versuche pro IP-Adresse
(`src/lib/rateLimit.ts`). Diese Zähler liegen nur im Arbeitsspeicher, verfallen nach 15 bis 60 Minuten und werden
nicht gespeichert.

Für die Fehlersuche gibt es im Admin einen Logviewer (`src/lib/logBuffer.ts`): die letzten 3000 Zeilen des Server-Logs,
ebenfalls nur im Arbeitsspeicher. Zu Bestellungen steht dort nur eine gekürzte Bestell-ID und das Ereignis (z. B.
„bezahlt“, „Label erstellt“), keine Namen, Adressen oder E-Mail-Adressen.

Dasselbe Server-Log bewahrt der Server zur Fehlersuche und Angriffserkennung 14 Tage auf (Systemprotokoll), danach wird
es automatisch gelöscht. Es enthält keine IP-Adressen von Besuchern: Auch der vorgeschaltete Webserver entfernt IP und
Header aus seinen Meldungen. Gespeichert werden IP-Adressen nur bei Anmeldeversuchen am Server selbst (SSH, nicht am
Shop), damit Angreifer automatisch gesperrt werden können.

## Guthaben-Codes

Wer Guthaben kauft (`/guthaben`, `src/lib/vouchers.ts`), bezahlt einen Code zu 10, 25, 50 oder 100 €, ohne Empfänger und
ohne E-Mail. Der Kauf ist eine eigene Bestellung, an der die Zahlung hängt; sie wird gelöscht, sobald der Kunde das
möchte (Knopf auf der Kaufseite), spätestens 14 Tage nach Ausgabe des Codes.

Vom Code selbst speichert die Datenbank nur eine SHA-256-Prüfsumme und den Restbetrag (Tabelle `Voucher`): keine
Zahlung, keine Bestellung, keine Uhrzeit (nur das Datum, damit unbenutzte Codes nach 3 Jahren gelöscht werden können),
kein Verlauf. Wird mit einem Code bezahlt, steht an der Bestellung nur die Zahlart „voucher“, nie der Code. Ist das
Guthaben aufgebraucht, wird die Zeile gelöscht. Dadurch lässt sich aus unseren Daten nicht ablesen, welche Zahlung zu
welcher Sendung gehört. Grenzen: Der Zahlungsanbieter weiß, dass jemand bei uns Guthaben gekauft hat; wer gleichzeitig
die Datenbank laufend beobachtet, könnte Abbuchung und neue Bestellung zeitlich zuordnen.

## Protokoll der Admin-Aktionen

Was im Admin-Bereich passiert, wird dauerhaft protokolliert (`src/lib/audit.ts`): Anmeldungen, Änderungen an Zugängen,
Konfiguration und Einstellungen, Stornos, Label-Uploads, CSV-Exporte. Gespeichert werden Zeit, Admin-Benutzername,
Aktion und eine kurze Beschreibung (z. B. Bestell-ID oder der *Name* eines geänderten Konfigurationswerts, nie der Wert),
keine IP-Adressen und keine Kundendaten. Einträge werden nach 180 Tagen gelöscht.

## Anonyme Zugriffszahlen

Damit wir sehen, ob der Shop überhaupt besucht wird, zählt er Seitenaufrufe (`src/lib/traffic.ts`,
`src/components/TrafficBeacon.tsx`). Beim Laden von Startseite, Bestellseite, FAQ oder Support schickt der Browser nur
den Pfad (z. B. `/bestellen`) und beim ersten Aufruf die Seite, von der man kam. Der Server kürzt diese sofort auf die
reine Domain (z. B. `google.com`, ohne Link oder Suchbegriff) und erhöht einen Zähler. Gespeichert werden nur Summen
pro Stunde, also „Seite X, Stunde Y, Anzahl Z“.

Nicht erfasst werden IP-Adresse, Browser, Gerät, Cookies oder irgendeine Kennung, auch nicht verschlüsselt oder gehasht.
Deshalb können wir nicht einmal unterscheiden, ob 50 Aufrufe von 50 Menschen oder von einer Person kamen. Bestellseiten
und Support-Tickets werden nie gezählt, weil ihr geheimer Link im Pfad steckt.

## Abwehr von Angriffsversuchen

Automatische Scanner fragen ständig nach Dingen wie `/.env`, `/wp-login.php` oder `../../etc/passwd`. Solche
Anfragen erkennt der Shop an festen Mustern (`src/lib/security.ts`), beantwortet sie mit „nicht gefunden“ und zählt
sie pro Kategorie und Stunde. Ins Server-Log (nur Arbeitsspeicher, siehe oben) kommen Kategorie und der angefragte
Pfad, aber keine IP-Adresse. Ebenso protokolliert werden fehlgeschlagene Anmeldungen im Admin-Bereich (mit dem
eingegebenen Benutzernamen) und Zahlungsbenachrichtigungen mit falscher Signatur. Normale Besuche sind davon nicht
betroffen.

## Grenzen dieser Transparenz

Der veröffentlichte Code zeigt, wie der Shop gebaut ist. Dass auf dem Server genau dieser Stand läuft, lässt sich von
außen nicht technisch beweisen. Server-Konfiguration und Zugangsdaten sind aus Sicherheitsgründen nicht
veröffentlicht.

## Rechtliches

Der Code wird ausschließlich zur Einsicht veröffentlicht. Es wird keine Lizenz erteilt; alle Rechte vorbehalten.
