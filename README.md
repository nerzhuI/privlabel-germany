# DHL Label Shop

> **Transparenz:** Welche Daten der Shop speichert, wohin sie gehen und wie Kunden sie löschen, steht in
> [TRANSPARENZ.md](TRANSPARENZ.md). Der Code ist zur Einsicht veröffentlicht, ohne Lizenz (alle Rechte vorbehalten).

Kunden kaufen eine DHL-Sendungsnummer mit Tracking (PDF-Label zum Ausdrucken).
Absender auf der Sendung ist standardmäßig die Firma (`SHIPPER_*` in `.env`); der Kunde kann optional einen
eigenen Absender angeben (`Order.senderJson`), der dann im CSV-Export und auf dem Label steht. Jede Sendungsnummer wird der Bestellung und der Zahlung
zugeordnet und im Protokoll `OrderEvent` festgehalten (Vorgabe von DHL).

## Starten

```bash
npm install
cp .env.example .env
npx prisma migrate dev
npm run dev
```

Dann <http://localhost:3000> öffnen. Mit `SHIPPING_PROVIDER=mock` und der Testzahlart läuft alles ohne DHL-Zugang.

## Ablauf

1. Kunde wählt Größe, Abgabeart, Empfänger, E-Mail und Zahlart → `createOrder` legt die Bestellung an (`PENDING_PAYMENT`).
2. Zahlungsanbieter bestätigt die Zahlung → `markPaidAndFulfill` setzt `PAID` (nur einmal, Schutz gegen doppelte Labels).
3. **Manueller Versand (Standard, `SHIPPING_PROVIDER=manual` / `LETTER_PROVIDER=manual`):** Die Bestellung erscheint im Admin
   als „Bezahlt · Label offen“. Du kaufst das Label selbst (z. B. DHL Online-Frankierung, Empfängerdaten stehen zum Kopieren
   bereit) und lädst PDF/PNG/JPG + Sendungsnummer auf der Detailseite hoch → Status `FULFILLED`.
   Mit `dhl` / `internetmarke` / `mock` wird das Label stattdessen automatisch erstellt.
   **Viele Pakete auf einmal:** `/admin/batches` → „Sammelauftrag erstellen“ fasst bis zu 100 offene Pakete zusammen
   → CSV herunterladen → in der DHL Online Frankierung unter Datenimport → CSV hochladen, bezahlen, Druckformat
   „ein Label pro Seite“ → das PDF wieder im Sammelauftrag hochladen. Die App teilt es in Einzelseiten, erkennt
   Empfänger (Name + PLZ) und Sendungsnummer pro Seite und schlägt die Zuordnung vor; du prüfst und gibst frei.
   Ohne lesbaren Text im PDF wird nach CSV-Reihenfolge vorgeschlagen. Pakete & Päckchen und Briefe & Warensendung
   laufen in getrennten Sammelaufträgen. Für Briefe nennt DHL keine CSV-Produktschlüssel: Sie werden ohne Produkt
   exportiert, die Sammelauftrags-Seite zeigt, welche Positionen im Warenkorb welches Produkt bekommen.
   Für den Export müssen alle `SHIPPER_*`-Werte inkl. `SHIPPER_EMAIL` gesetzt sein (Absender, laut DHL Pflicht).
4. Kunde sieht alles unter `/order/<token>`. Der Token ist sein einziger Zugang (kein Kundenkonto).
   Hat er eine E-Mail angegeben, öffnet „Kunde per E-Mail informieren“ im Admin eine vorausgefüllte Mail in deinem Mailprogramm.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `prisma/schema.prisma` | `Order` und das Protokoll `OrderEvent` |
| `src/lib/products.ts` | Produkte, Einkaufspreise und Preisformel (Pakete × 1,75, Briefe (+2 €) × 1,5) |
| `src/lib/payments/` | Zahlarten (bisher nur Testzahlung) |
| `src/lib/shipping/manual.ts` | Manueller Versand (Label-Upload im Admin) |
| `src/lib/shipping/mock.ts` | Fake-Sendungen für die Entwicklung |
| `src/lib/shipping/dhl.ts` | DHL Parcel DE Shipping API v2 (Sandbox/Produktion) |
| `src/lib/fulfillment.ts` | Zahlung bestätigen → Sendung erstellen → Dateien speichern |
| `src/app/` | Shop-Seite, Testkasse, Bestellseite, Datei-Download |

Labels liegen in `storage/labels/` (nicht öffentlich, nur über den Bestell-Token abrufbar).

## Produktion

Docker Compose mit PostgreSQL, einem Schritt zum Schema-Abgleich (`migrate`, `prisma db push`), der App
(Next.js standalone, siehe `Dockerfile`) und Caddy als Reverse-Proxy mit HTTPS. Lokal läuft SQLite; das
`Dockerfile` stellt das Schema beim Bauen auf PostgreSQL um. Server-spezifische Dateien (Compose, Caddy,
`.env`, Zugangsdaten) gehören nicht in dieses Repository.

## Admin-Bereich

`/admin`, Anmeldung mit Benutzername und Passwort (Tabelle `AdminUser`, Passwörter als scrypt-Hash).
**Standardzugang:** Gibt es noch keinen Benutzer, wird beim ersten Login-Versuch `admin` / `admin` angelegt.
Danach muss sofort ein eigenes Passwort gesetzt werden (mind. 12 Zeichen); vorher ist nichts anderes erreichbar.
Nach dem ersten Deployment deshalb **sofort selbst anmelden**, sonst könnte das jemand anderes tun.

- **Rollen:** Alle Benutzer bearbeiten Bestellungen, Sammelaufträge und Support, schalten Zahlarten und Produkte und
  sehen die Logs. Nur mit **Admin-Rolle**: Benutzer verwalten, Konfiguration ändern, Wartungsmodus schalten. Es gibt
  immer mindestens einen Admin; fehlt er (z. B. nach dem Update, das die Rolle eingeführt hat), werden beim Start alle
  bestehenden Benutzer zu Admins.
- **Benutzer** (`/admin/benutzer`, Admin-Rolle): anlegen, Rolle vergeben/entziehen, Passwort zurücksetzen, löschen
  (nicht sich selbst, nicht den letzten Admin). Neue und zurückgesetzte Zugänge müssen beim nächsten Login ein eigenes
  Passwort setzen.
- **Einstellungen** (`/admin/einstellungen`): Zahlarten und Produkte an-/abschalten (abgeschaltete verschwinden aus
  Startseite und Bestellformular und werden serverseitig abgelehnt). **Wartungsmodus** (Admin-Rolle): sperrt neue
  Bestellungen mit Hinweistext; Bestellseiten über ihren Link, Zahlungen, Webhooks, Support und Admin laufen weiter.
- **Konfiguration** (`/admin/konfiguration`, Admin-Rolle): ausgewählte `.env`-Werte (PayPal, BTCPay, SMTP,
  Zahlungserinnerung, Admin-Links) ohne Neustart überschreiben oder auf die Server-`.env` zurücksetzen. Jede Änderung
  braucht das eigene Passwort. Gespeichert in der Tabelle `Setting`, AES-256-GCM-verschlüsselt mit einem Schlüssel aus
  `ADMIN_SESSION_SECRET`. Nicht änderbar: `DATABASE_URL`, `ADMIN_SESSION_SECRET`, `APP_URL`, Testzahlart.
- **Logs** (`/admin/logs`): Server-Log im Browser, Abfrage alle 1–30 s, Filter. Taste `s` hält das Mitscrollen an
  bzw. setzt es fort. Der Puffer (letzte 3000 Zeilen) liegt nur im Arbeitsspeicher.
- **Traffic** (`/admin/traffic`): anonyme Seitenaufrufe in Echtzeit (Diagramme: letzte 5 Min in 5-s-Schritten, letzte
  Stunde, 24 h, 30 Tage), Top-Seiten, Herkunfts-Domains, Bestellungen/Umsatz dazu. Ohne IP, Cookie oder Kennung, siehe
  TRANSPARENZ.md. Live-Werte im Arbeitsspeicher, Stundensummen in der Tabelle `TrafficHour`.
- **Angriffsversuche** (Traffic-Seite, Log-Präfix `[security]`): Der Proxy (`src/proxy.ts`) erkennt Scanner-Anfragen
  (`.env`, `.git`, WordPress, PHP, `../`, Backups, ungültige `Next-Action`-Header) per Muster (`src/lib/security.ts`),
  leitet sie intern an `/api/probe` um (404, Zählung ohne IP). Dazu fehlgeschlagene Admin-Logins, Login-Sperren und
  Webhooks mit falscher Signatur.
- **Links** in der Admin-Leiste (BTCPay-Store, PayPal-App, Hosting …): `ADMIN_QUICK_LINKS` in der `.env` oder unter
  Konfiguration, Format `Name | https://…; Name2 | https://…`.
- **Protokoll** (`/admin/protokoll`, Admin-Rolle): wer hat wann was gemacht (Tabelle `AuditLog`, `src/lib/audit.ts`),
  ohne IP, 180 Tage. Sicherheitsrelevantes (Login-Sperre, Benutzer/Rollen, Konfiguration, Einstellungen, Verteiler,
  CSV-Export, Test-Bezahlung, gefälschte Webhooks, Scanner-Wellen ab 300/Stunde) geht zusätzlich als E-Mail an alle mit
  dem Ereignis „Sicherheit“; jede erfolgreiche Anmeldung an alle mit „Anmeldung im Admin“.
- **Passwort ändern** (`/admin/passwort`, Klick auf den eigenen Namen): meldet alle anderen Sitzungen ab.
- Sitzung: signiertes httpOnly-Cookie (12 h, `ADMIN_SESSION_SECRET`, mind. 32 Zeichen) mit Benutzer-ID und
  Sitzungsversion. Jede Admin-Seite, -Aktion und -API prüft sie gegen die Datenbank, nicht nur die Middleware.
- Login-Bremse: 10 Fehlversuche pro Benutzername bzw. 20 pro IP in 15 Minuten.
- Übersicht mit Kennzahlen, Suche und Statusfilter; Detailseite mit Empfänger, Absender, Zahlung, Label und Protokoll;
  CSV-Export `/api/admin/export` (Sendungsnummer ↔ Bestellung ↔ Zahlung).

## Sicherheit

- Next.js 16.5.2 und zod 4, `npm audit`: 0 Schwachstellen. Die Auth-Schranke heißt in Next 16 `src/proxy.ts` (früher Middleware).
- Sicherheits-Header in `next.config.ts` (kein Einbetten, `Referrer-Policy: no-referrer` schützt die Tokens in
  Bestell-Links, HSTS in Produktion, `noindex` für Bestell-, Support- und Admin-Seiten).
- Testzahlart ist in Produktions-Builds immer aus.
- Begrenzungen pro IP: Bestellungen, Support-Anfragen, Antworten, Löschungen. Die Zähler liegen im Arbeitsspeicher
  (eine Instanz). Hinter einem Reverse-Proxy muss er `X-Real-IP`/`X-Forwarded-For` setzen.

## Einschreiben (Internetmarke)

Briefprodukte laufen über die INTERNETMARKE-REST-API der Deutschen Post (`src/lib/shipping/internetmarke.ts`).
Mit `LETTER_PROVIDER=mock` entstehen Platzhalter, mit `internetmarke` echte Marken über die Portokasse.
Produktnummern (PPL) und Porto in Cent stehen in `.env` und müssen zum aktuellen PPL-Katalog passen.
Liefert die API keine Sendungsnummer (`trackId`), wird die Bestellung als Fehler markiert statt als fertig.

## Bitcoin (BTCPay Server)

Zahlart `btcpay`, aktiv sobald `BTCPAY_URL`, `BTCPAY_STORE_ID`, `BTCPAY_API_KEY` und `BTCPAY_WEBHOOK_SECRET` gesetzt sind.

1. BTCPay Server betreiben (selbst gehostet oder bei einem BTCPay-Hoster), Store anlegen, eigene Wallet verbinden
   (optional Lightning).
2. API-Key anlegen mit `btcpay.store.cancreateinvoice` und `btcpay.store.canviewinvoices`.
3. Webhook anlegen: URL `<APP_URL>/api/webhooks/btcpay`, Secret = `BTCPAY_WEBHOOK_SECRET`,
   Ereignisse mindestens „Invoice settled“, „Invoice expired“, „Invoice invalid“.

Ablauf: Bestellung → Rechnung in EUR bei BTCPay → Kunde zahlt dort → Webhook (Signatur wird geprüft) →
Rechnung wird erneut abgefragt und gegen Bestell-ID, Betrag und Währung geprüft → erst dann Label.
An BTCPay gehen nur Bestell-ID und Betrag. `BTCPAY_SPEED_POLICY=MediumSpeed` wartet auf 1 Bestätigung.
Rückerstattungen laufen noch manuell über BTCPay.

## Guthaben-Codes

`/guthaben` (Kauf, Restguthaben), `src/lib/vouchers.ts`, Zahlart `voucher` im Bestellformular. Ein Kauf ist eine
Bestellung mit `productCode` `GUTHABEN-<Cent>` und `recipientJson` `{}`; nach der Zahlung erzeugt `markPaidAndFulfill`
den Code (`Order.voucherCode`, Seite `/guthaben/kauf/<token>`). Tabelle `Voucher`: nur SHA-256 des Codes, Restbetrag,
Datum. Einlösen bucht atomar ab und speichert den Code nicht an der Bestellung. Storno einer mit Guthaben bezahlten
Bestellung (Admin) bzw. Löschen vor dem Label (Kunde) erzeugt einen neuen Code als Gutschrift (`Order.creditCode` bzw.
`/order/geloescht#gutschrift=…`). Storno eines Guthaben-Kaufs macht den Code ungültig. Admin → Verwaltung → Guthaben:
Summen und Code von Hand erstellen (Protokoll + Sicherheits-Mail). Unbenutzte Codes werden nach 3 Jahren gelöscht.

## Löschen durch den Kunden

Auf der Bestellseite (`/order/<token>`) kann der Kunde seine Bestellung selbst löschen; der Link genügt als Nachweis.
Ohne Sendungsnummer/Label muss er zusätzlich „delete“ eintippen (auch serverseitig geprüft).
`src/lib/deleteOrder.ts` entfernt Bestellung, Protokoll, Support-Anfragen samt Nachrichten und die Label-Datei,
mit `PRAGMA secure_delete`, damit die Daten nicht in freien SQLite-Seiten lesbar bleiben. Ein Sammelauftrag ohne
Bestellungen wird entfernt; das Sammel-PDF wird gelöscht, sobald ein Auftrag abgeschlossen ist.
Nicht erfasst: BTCPay-Rechnung, der Kauf bei DHL und bereits heruntergeladene CSV-Dateien.

**Automatische Löschung** (`src/lib/retention.ts`, Fristen in `src/lib/retentionRules.ts`, stündlich aus
`src/instrumentation.ts`): Label bereitgestellt (`Order.fulfilledAt`) + 14 Tage, unbezahlt + 7 Tage, storniert + 14 Tage,
Support-Anfragen ohne Bestellung 30 Tage nach der letzten Nachricht. Bezahlte Bestellungen ohne Label (PAID/FAILED)
werden nie automatisch gelöscht. Eine Support-Nachricht jünger als 7 Tage schiebt die Löschung auf. Ergebnis als
Sammeleintrag im Admin-Protokoll. Fristen nur zusammen mit FAQ (`src/components/home/Faq.tsx`) und TRANSPARENZ.md ändern.

## Stripe (Karte, Apple Pay, Google Pay)

Zahlart `stripe`, aktiv sobald `STRIPE_SECRET_KEY` gesetzt ist (`src/lib/payments/stripe.ts`, Checkout per Weiterleitung,
kein Stripe-JavaScript im Shop, kein npm-Paket). Welche Zahlmethoden erscheinen, steuert das Stripe-Dashboard
(Einstellungen → Zahlungsmethoden; empfohlen: Karten, Apple Pay, Google Pay; SEPA-Lastschrift und Link aus).

1. Eingeschränkten Schlüssel anlegen: Checkout Sessions *Schreiben*, PaymentIntents *Lesen*, sonst nichts.
   Als `STRIPE_SECRET_KEY` (im Admin unter Konfiguration oder in der `.env`).
2. Webhook-Endpunkt `<APP_URL>/api/webhooks/stripe` mit den Ereignissen `checkout.session.completed`,
   `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`,
   `charge.refunded`, `charge.dispute.created`; Signaturgeheimnis `whsec_…` als `STRIPE_WEBHOOK_SECRET`.

Ablauf: Checkout-Session (Bestell-ID, Produktname, Betrag) → Kunde zahlt bei Stripe → Rücksprung
`/api/payments/stripe/return` fragt die Session bei Stripe ab und prüft Bestell-ID, Betrag und Währung → erst dann
Label. Der Webhook macht dasselbe, falls der Rücksprung fehlt. Abgelaufene Zahlseiten (24 h) stornieren die Bestellung.
Erstattungen laufen über das Stripe-Dashboard und werden protokolliert; Rückbuchungen lösen eine Admin-Benachrichtigung
aus. `STRIPE_API_BASE` nur für Tests.

## PayPal und Kreditkarte

Zahlarten `paypal` und `paypal_card`, aktiv sobald `PAYPAL_CLIENT_ID` und `PAYPAL_CLIENT_SECRET` gesetzt sind
(`src/lib/payments/paypal.ts`, Orders API v2 per Weiterleitung). „Kredit- oder Debitkarte“ öffnet PayPal direkt
in der Gast-Kartenzahlung; dafür muss im PayPal-Geschäftskonto „PayPal-Konto optional“ eingeschaltet sein.

1. developer.paypal.com → App anlegen, Client-ID/Secret in `.env` (`PAYPAL_SANDBOX="true"` zum Testen).
2. In der App einen Webhook anlegen: URL `<APP_URL>/api/webhooks/paypal`, Ereignisse `CHECKOUT.ORDER.APPROVED`,
   `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.REFUNDED`, `PAYMENT.CAPTURE.REVERSED`;
   die Webhook-ID kommt in `PAYPAL_WEBHOOK_ID`.

Ablauf: PayPal-Order (nur Bestell-ID und Betrag, keine Adresse) → Kunde gibt frei → Rücksprung
`/api/payments/paypal/return` bucht ab und prüft Bestell-ID, Betrag und Währung → erst dann Label.
Schließt der Kunde vorher den Browser, schließt der Webhook die Zahlung ab. Rückerstattungen/Rückbuchungen
werden an der Bestellung markiert, aber nicht automatisch verarbeitet.

## E-Mails

`src/lib/mail.ts` (SMTP über nodemailer, Werte siehe `.env.example`), Inhalte und Auslöser in `src/lib/notify.ts`.

- **An Kunden** (nur mit angegebener E-Mail): Zahlung eingegangen, Label fertig (beim ersten Label, nicht bei Korrekturen),
  Antwort vom Support. Ohne Name/Adresse; Link zur Bestellseite und zum Löschen.
- **Betreiber-Verteiler** (`/admin/benachrichtigungen`): Adressen mit abonnierbaren Ereignissen – neue bezahlte Bestellung,
  neue (unbezahlte) Bestellung, Support, Zahlungsproblem, vom Kunden gelöschte Bestellung. Mit Testmail-Knopf.
- Versand läuft im Hintergrund; Ergebnis steht im Bestellprotokoll (`EMAIL`, ohne Adresse). Ohne SMTP wird nichts verschickt.

**Zahlungserinnerung:** Unbezahlte Bestellungen mit E-Mail bekommen einmalig nach `PAYMENT_REMINDER_MINUTES`
(Standard 10, `0` = aus) eine Erinnerung mit Link zur Bestellseite. Läuft im Server-Prozess (`src/instrumentation.ts`,
jede Minute); nicht für Bestellungen älter als 24 Stunden.

## Support

Kunden schreiben über `/support` oder direkt auf ihrer Bestellseite. Antworten aus `/admin/support` erscheinen
auf der Anfrage- bzw. Bestellseite (E-Mail-Versand fehlt noch).

## Logo und Vorschaubilder

- Logo: `public/logo.png` (quadratisch). Für das Browser-Icon zusätzlich als `src/app/icon.png` ablegen.
- Beispiel-Labels für „Das bekommst du“: `public/previews/paket.png` und `public/previews/einschreiben.png`,
  erzeugt aus den Testzugängen. Bitte keine selbst nachgebauten Labels verwenden.

## Offen

- Echte Zahlarten (und Rückerstattung beim Storno)
- E-Mail mit Bestell-Link
- Briefe/Einschreiben über die Internetmarke-API
- Postgres für Produktion
