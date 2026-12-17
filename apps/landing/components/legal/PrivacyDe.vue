<!-- The body of /privacy in German: the same policy as PrivacyEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Die App auf deinem Computer braucht kein Konto und schickt uns nichts.
    Diese Seite handelt vom Cloud-Dienst: was wir speichern, sobald du dich
    registrierst, wo es liegt und wie du es wieder loswirst.
  </p>

  <h2>Wer verantwortlich ist</h2>
  <p>
    <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>
    mit Sitz in {{ operatorLocation }} entscheidet, was hier erhoben wird und
    warum. Fragen, Anliegen, Beschwerden:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Was wir speichern</h2>
  <ul>
    <li>
      <strong>Dein Konto</strong> – E-Mail-Adresse, Passwort (gehasht; das
      Anmeldesystem hält es, wir sehen es nie), Benutzername und Anzeigename,
      wenn du sie festlegst.
    </li>
    <li>
      <strong>Was du in Cloud-Ordner legst</strong> – Dateien, Notizen,
      Stiftzeichnungen, Verbindungen, Namen und Dateiattribute.
    </li>
    <li>
      <strong>Teilen</strong> – die E-Mail-Adressen, die du in eine Einladung
      eingibst (eine offene Einladung verfällt nach 14 Tagen), und wer Mitglied
      wovon ist, mit welcher Rolle.
    </li>
    <li>
      <strong>Hub-Veröffentlichungen</strong> – Slug, Beschreibung, Tags, das
      Coverbild, das du hochlädst, und wie oft andere den Ordner kopiert haben.
    </li>
    <li>
      <strong>Meldungen</strong> – wer welche Veröffentlichung gemeldet hat
      und den Text dazu. Moderatoren sehen sie, andere Besucher nicht.
    </li>
    <li>
      <strong>Wie das Produkt genutzt wird</strong> – wann ein Upload in die
      Cloud beginnt, hängt oder fertig wird und wann du an ein Speicher- oder
      Dateigrößenlimit stößt: Größen, Anzahl und Typen der Dateien und was du in
      das Freitextfeld auf diesen Bildschirmen schreibst. So entstehen die
      Zahlen 100 MB und 25 MB ohne Umfrage.
    </li>
    <li>
      <strong>Messung</strong> – pro Tag die Bytes, die deine öffentlichen
      Ordner an Menschen ausgeliefert haben, mit denen sie nicht geteilt sind,
      und die Bytes, die dein Konto aus öffentlichen Ordnern anderer lädt.
    </li>
    <li>
      <strong>Technische Aufzeichnungen</strong> – Serverprotokolle und die
      Zähler, die Anfragelimits durchsetzen, nach IP-Adresse. Der
      Fair-Use-Anteil eines öffentlichen Links wird pro IPv4-Adresse oder
      IPv6-/64 gezählt.
    </li>
    <li>
      <strong>Abrechnung</strong> – wenn du einen bezahlten Tarif kaufst: der
      Tarif, monatlich oder jährlich, sein Status (aktiv, Zahlung
      fehlgeschlagen, gekündigt), das Ende des laufenden Zeitraums und die
      Kennung deines Abonnements bei Polar. Wir protokollieren auch die
      Abrechnungsereignisse, die Polar uns schickt: Art und Zeit, das
      Abonnement, seinen Status und das Produkt. Kartendaten gehen an Polar und
      Stripe; wir sehen sie nie.
    </li>
    <li>
      <strong>Feedback</strong> – wenn du aus der App eine Nachricht schickst,
      behalten wir die E-Mail-Adresse, die Kategorie (Fehler, Idee oder
      Sonstiges), die Nachricht und angehängte Screenshots (bis zu fünf), damit
      wir sie lesen und antworten können.
    </li>
    <li v-if="ai_credits">
      <strong>Pile Commander AI</strong> — dein Credit-Guthaben und ein Verlauf von Gutschriften, Käufen und Abbuchungen: für jede KI-Anfrage das Modell, die Anzahl der Tokens und die Kosten. Was eine Anfrage gesendet hat und die Antwort speichern wir nicht.
    </li>
  </ul>

  <h2>Wo es gespeichert wird</h2>
  <p>
    Die Datenbank und das Anmeldesystem laufen bei Supabase in Irland
    (<code>eu-west-1</code>). Die Dateien in deinen Cloud-Ordnern liegen in
    einem privaten Backblaze-B2-Bucket in der EU (<code>eu-central-003</code>, Niederlande)
    und werden nur über Links ausgeliefert, die wir für jeweils einen Leser
    signieren. An Feedback angehängte Screenshots bleiben im selben irischen
    Supabase-Projekt wie die Nachricht, nicht in diesem Bucket.
  </p>

  <h2>Wer es außerdem verarbeitet</h2>
  <ul>
    <li>Supabase – Datenbank, Konten, Live-Aktualisierungen und Feedback-Screenshots (Irland).</li>
    <li>Backblaze B2 – Dateispeicher (EU).</li>
    <li>
      Cloudflare – der Worker unter <code>files.pile-commander.net</code>, über den deine Dateien heruntergeladen (und bis 95 MB hochgeladen) werden: Er prüft unseren signierten Link, liest die Datei aus dem privaten Bucket und kann bis zu einem Jahr lang eine Kopie im Edge-Cache von Cloudflare behalten, damit wiederholtes Öffnen schneller geht. Eine zwischengespeicherte Kopie wird nur gegen einen gültigen Link ausgeliefert. Cloudflare führt außerdem die Roboterprüfung (Turnstile) bei der Registrierung aus.
    </li>
    <li>Render – der API-Server.</li>
    <li>Vercel – Hosting der App und dieser Website sowie Besuchsstatistik dieser Website.</li>
    <li>Plunk – E-Mails für Anmeldung, Einladungen und Moderation.</li>
    <li>
      Polar – der Merchant of Record für bezahlte Tarife: Bezahlvorgang,
      Zahlungen, Umsatzsteuer und MwSt., Quittungen und das Abrechnungsportal.
      Wenn du einen Bezahlvorgang startest, geben wir Polar die E-Mail-Adresse
      deines Kontos und eine interne Konto-ID weiter; was du beim Bezahlen
      eingibst, geht direkt an Polar. Polar verarbeitet Karten über Stripe, und
      für diese Daten gilt die eigene Datenschutzerklärung von Polar.
    </li>
    <li>
      Have I Been Pwned – wenn ein Passwort festgelegt oder zur Anmeldung
      genutzt wird, schickt das Anmeldesystem die ersten fünf Zeichen seines
      SHA-1-Hashs dorthin, um bekannte geleakte Passwörter abzulehnen. Das
      Passwort selbst wird nicht gesendet.
    </li>
    <li v-if="ai_credits">
      Fireworks AI — betreibt das Modell hinter Pile Commander AI (USA). Wenn du es nutzt, geht, was eine Aktion braucht — Datei- und Ordnernamen, Notiztext und auf 512 px verkleinerte Bilder —, über unseren Server an Fireworks, um die Antwort zu erzeugen. Richtest du stattdessen einen eigenen KI-Anbieter ein, sendet die App dasselbe direkt an ihn. Keine Datenspeicherung: Weder wir noch Fireworks speichern Anfragen oder Antworten — sie werden weder in Logs noch auf die Festplatte geschrieben. Um schneller zu antworten, kann Fireworks einen gehashten Cache des Anfangs einer Anfrage bis zu 24 Stunden im Arbeitsspeicher halten, nur für unser Konto.
    </li>
  </ul>
  <p>
    Diese Website zählt Besuche mit Vercel Web Analytics: die geöffnete Seite,
    die Website, von der du kommst, dein Land, Browser, Betriebssystem und
    Gerätetyp. Sie setzt keine Cookies und folgt dir nicht auf andere
    Websites; ein Besuch wird an einem Hash der Anfrage erkannt, den Vercel
    innerhalb eines Tages verwirft. Die App selbst hat keine Analyse. Es gibt
    keine Werbetracker auf dieser Website oder in der App, und wir verkaufen
    nichts an niemanden.
  </p>

  <h2>Was andere sehen</h2>
  <p>
    Einen privaten Cloud-Ordner siehst du und die Menschen, mit denen du ihn
    teilst. Einen nicht gelisteten öffentlichen Link sieht jeder, der die URL
    hat, live, während du weiterschreibst. Eine Hub-Veröffentlichung ist in
    der öffentlichen Galerie zu sehen, mit deinem Benutzernamen und
    Anzeigenamen. Meldungen werden anderen Besuchern nicht gezeigt.
  </p>
  <p>
    Zwei Dinge übersieht man leicht. Alle, die einen Ordner mit dir teilen,
    sehen die E-Mail-Adresse jeder anderen Person darin, auch deine. Und
    Vorschaubilder werden nur für öffentliche Ordner erzeugt – ein privater
    wird auf unseren Servern nie gerendert.
  </p>

  <h2>Cookies und Browserspeicher</h2>
  <p>
    Die App speichert deine Anmeldesitzung im Browser, damit du dich nicht
    zweimal am Tag anmelden musst. Diese Website speichert ein Cookie für die
    Einstellung hell/dunkel. Keine Drittanbieter-Cookies, keine Tracking-Pixel.
  </p>

  <h2>Wie lange wir es aufbewahren</h2>
  <ul>
    <li>
      Papierkorb: Einträge werden 30 Tage nach dem Löschen endgültig entfernt;
      die Dateien dahinter verschwinden ein, zwei Tage später aus dem Speicher
      – das ist auch das Zeitfenster, um ein versehentliches Löschen
      rückgängig zu machen.
    </li>
    <li>Offene Einladungen: 14 Tage, dann wird der Eintrag gelöscht.</li>
    <li>
      Über dem Tariflimit: Liegt ein Konto 90 Tage nach dem Wechsel in einen
      kleineren Tarif oder zu Free immer noch über seinem Limit, können seine
      Cloud-Ordner gelöscht werden, beginnend mit den am längsten nicht
      geänderten, bis es passt. Wir schreiben 30 und 7 Tage vorher.
    </li>
    <li>
      Das Löschen eines Cloud-Ordners löscht seinen Inhalt. Das Löschen deines
      Kontos (in der App, nach erneuter Anmeldung) entfernt das Konto und alles,
      was daran hängt, einschließlich Nutzungsaufzeichnungen und Messzählern.
    </li>
    <li>
      Serverprotokolle: ein kurzes betriebliches Zeitfenster. Backups bei
      unseren Anbietern bleiben etwas länger.
    </li>
    <li>
      Feedback: die Screenshots 90 Tage, die Nachricht selbst höchstens ein
      Jahr. Das Löschen deines Kontos löscht auch die Nachrichten, die von
      seiner E-Mail-Adresse gesendet wurden, und auf Wunsch löschen wir sie
      früher.
    </li>
    <li>
      Abrechnung: Dein Tarif und die Abonnementdaten bleiben, solange das Konto
      besteht. Das Protokoll der Abrechnungsereignisse enthält keine Karten-
      oder Kontaktdaten und bleibt nach dem Löschen des Kontos erhalten, für
      Buchhaltung und Erstattungen. Polar bewahrt seine Zahlungsunterlagen so
      lange auf, wie Steuer- und Buchhaltungsrecht es verlangen.
    </li>
    <li v-if="ai_credits">
      Pile Commander AI: Guthaben und Verlauf bleiben, solange das Konto besteht.
    </li>
  </ul>

  <h2>Deine Möglichkeiten</h2>
  <p>
    Du kannst dein Profil in der App einsehen und korrigieren, einen ganzen
    Ordner als <code>.pile</code> exportieren, einen Cloud-Ordner löschen und
    das Konto selbst löschen. Für alles, was du nicht in der App erledigen
    kannst – eine Kopie dessen, was wir speichern, eine Berichtigung, einen
    Widerspruch oder eine Löschung, die du bestätigt haben möchtest –,
    schreib an <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Wenn du
    in der EU oder im Vereinigten Königreich bist, hast du außerdem das Recht,
    dich bei deiner Datenschutzaufsichtsbehörde zu beschweren.
  </p>

  <h2>Kinder</h2>
  <p>
    Der Dienst ist nicht für Personen unter 13 Jahren gedacht, und wo das
    örtliche Recht ein höheres Alter für die Einwilligung in die
    Datenverarbeitung festlegt, gilt dieses. Erfahren wir, dass ein Konto
    jemand Jüngerem gehört, löschen wir es.
  </p>

  <h2>Sicherheit</h2>
  <p>
    Der Zugriff wird in der Datenbank selbst durchgesetzt, Zeile für Zeile,
    nicht nur in der App. Der Datei-Bucket ist privat: Downloads laufen über
    Links, die ablaufen (standardmäßig nach 15 Minuten), und Passwörter
    verwaltet das Anmeldesystem – wir speichern sie nie. Wenn du eine Lücke
    findest, steht auf der Seite <NuxtLink to="/support">Support</NuxtLink>,
    wohin du schreiben kannst.
  </p>

  <h2>Änderungen</h2>
  <p>
    Wenn sich diese Seite ändert, ändert sich auch das Datum oben. Bei
    wesentlichen Änderungen schreiben wir an die Adresse deines Kontos.
  </p>
</template>
