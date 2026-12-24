<!-- The body of /terms in German: the same terms as TermsEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, governingLaw, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Pile Commander ist ein Dateimanager und ein kreativer Raum. Die App auf
    deinem Computer funktioniert ohne Konto, und diese Bedingungen regeln
    nicht, was du dort tust. Was folgt, betrifft den Cloud-Dienst: Ordner, die
    du in der Cloud aufbewahrst, Einladungen, öffentliche Links, die optionale
    Veröffentlichung im Hub und die bezahlten Tarife für mehr Platz. Er ist
    kein allgemeiner Datei-Hoster.
  </p>

  <h2>Wer wir sind</h2>
  <p>
    Der Dienst wird betrieben von <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>
    mit Sitz in {{ operatorLocation }}. Fragen zu diesen Bedingungen gehen an
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Konten</h2>
  <p>
    Du registrierst dich mit einer E-Mail-Adresse und einem Passwort und
    bestätigst die Adresse, bevor das Konto funktioniert. Wir nutzen sie auch,
    um deine Einladungen zuzustellen und dich zu Moderationsfragen zu
    erreichen. Du musst mindestens 13 Jahre alt sein und alt genug, um dort,
    wo du lebst, in die Verarbeitung deiner Daten einzuwilligen – in weiten
    Teilen der EU sind das 16.
  </p>
  <p>
    Du bist verantwortlich für das, was du hochlädst, und dafür, wen du
    einlädst. Gib dein Passwort nicht weiter. Du kannst das Konto in der App
    löschen; sie bittet dich vorher, dich erneut anzumelden. Wir können ein
    Konto sperren, das den Dienst oder diese Bedingungen missbraucht.
  </p>

  <h2>Deine Inhalte</h2>
  <p>
    Was du hochlädst, bleibt deins. Damit der Dienst funktioniert, erlaubst du
    uns, es zu speichern, es den Menschen auszuliefern, mit denen du es
    teilst, die Kopien in den Backups unserer Anbieter zu behalten und – nur
    für öffentliche Ordner – Vorschaubilder zu erzeugen, damit Besucher nicht
    deine Originale laden müssen.
  </p>
  <p>
    Ein öffentlicher Ordner ist live: Jeder mit dem Link sieht ihn so, wie er
    gerade ist, keine eingefrorene Kopie. Solange „Kopien und .pile-Downloads
    erlauben“ aktiv ist, können Besucher den Ordner in ihr eigenes Konto
    kopieren oder als <code>.pile</code> herunterladen. Einen Ordner aus dem
    Hub zu nehmen, macht ihn nicht privat – das ist ein eigener Schalter in der
    App.
  </p>

  <h2>Verbotene Inhalte</h2>
  <p>
    Du darfst nichts veröffentlichen, teilen oder im Hub zeigen, was dort, wo
    wir tätig sind, rechtswidrig ist, unter anderem: Darstellungen sexuellen
    Missbrauchs von Kindern; Inhalte, die Minderjährige ausbeuten oder
    gefährden; terroristische Inhalte; Schadsoftware; intime Bilder ohne
    Einwilligung; Doxxing; oder Material, das Urheberrechte, Marken oder andere
    Rechte Dritter verletzt.
  </p>

  <h2>Missbrauch des Dienstes</h2>
  <p>
    Spam, Phishing und die Nutzung des Hubs als kostenloser Datei-Hoster für
    Fremde sind verboten. Ebenso das Umgehen der Limits: massenhaftes
    Herunterladen öffentlicher Ordner anderer, das Automatisieren der App, um
    Kontingente, Anfragelimits oder die Fair-Use-Messung öffentlicher Links zu
    umgehen, oder das Anlegen weiterer Konten zu diesem Zweck.
  </p>

  <h2>Limits und Fair Use</h2>
  <p>
    Free gibt einem Konto 100 MB für seine Cloud-Ordner und den Papierkorb
    zusammen, eine einzelne Datei bis 25 MB und 3 Veröffentlichungen im Hub.
    Bezahlte Tarife geben mehr Platz, größere Dateien und den Hub ohne Limit;
    ihre Zahlen stehen auf der Seite <NuxtLink to="/pricing">Preise</NuxtLink>.
    Was ein öffentlicher Ordner an Menschen ausliefert, mit denen er nicht
    geteilt ist, wird monatlich gegen das Kontingent des Besitzers gemessen,
    und Anfragen sind begrenzt.
  </p>
  <p>
    Wir können diese Zahlen ändern, während wir lernen, wie sie sein sollten.
    Was du bereits hochgeladen hast, sperren oder löschen wir nicht
    stillschweigend.
  </p>

  <h2>Bezahlte Tarife und Abrechnung</h2>
  <p>
    Bezahlte Tarife sind Abonnements für mehr Platz in der Cloud, monatlich
    oder jährlich im Voraus bezahlt. Sie unterscheiden sich darin, wie viel
    Platz sie geben, nicht darin, was die App kann. Die Tarife und ihre Preise
    stehen auf der Seite <NuxtLink to="/pricing">Preise</NuxtLink>.
  </p>
  <p>
    Zahlungen wickelt Polar (Polar Software, Inc.) ab, unser Merchant of
    Record. Polar verkauft dir das Abonnement, belastet dein Zahlungsmittel,
    fügt die Umsatzsteuer oder MwSt. deines Landes hinzu oder schließt sie ein
    und schickt die Quittungen; für den Kauf gelten die Verkaufsbedingungen von
    Polar. Um eine Zahlung deinem Konto zuzuordnen, geben wir Polar die
    E-Mail-Adresse deines Kontos und eine interne Konto-ID weiter.
  </p>
  <p>
    Ein Abonnement verlängert sich am Ende jedes Zeitraums automatisch, bis es
    gekündigt wird. Der Wechsel in einen größeren Tarif gilt sofort, und du
    zahlst die Differenz für den Rest des laufenden Zeitraums; der Wechsel in
    einen kleineren gilt ab Beginn des nächsten Zeitraums.
  </p>
  <p>
    Schlägt eine Verlängerungszahlung fehl, bleibt dein Tarif, während Polar
    es erneut versucht, bis zu etwa drei Wochen, und du kannst das
    Zahlungsmittel im Abrechnungsportal aktualisieren. Geht die Zahlung
    trotzdem nicht durch, endet das Abonnement und das Konto wechselt zu Free.
  </p>
  <p>
    Ändert sich der Preis deines Tarifs, schreiben wir dir mindestens 30 Tage
    bevor der neue Preis für dein Abonnement gilt, und du kannst vorher
    kündigen.
  </p>

  <h2>Kündigung und Erstattungen</h2>
  <p>
    Du kannst jederzeit im Abrechnungsportal kündigen, auf das die App
    verlinkt. Der Tarif bleibt bis zum Ende des bezahlten Zeitraums; danach
    wechselt das Konto zu Free.
  </p>
  <p>
    Passt ein bezahlter Tarif nicht zu dir, schreib uns innerhalb von 14 Tagen
    nach deiner ersten Zahlung, und wir erstatten sie vollständig. Spätere
    Zahlungen und Verlängerungen werden nicht erstattet, außer wenn das Gesetz
    es verlangt. Das Löschen deines Kontos kündigt sein Abonnement sofort; der
    ungenutzte Teil des Zeitraums wird nicht erstattet, abgesehen von der
    14-Tage-Erstattung der ersten Zahlung.
  </p>
  <p>
    Wechselt ein Konto in einen kleineren Tarif oder zu Free und enthält mehr,
    als das neue Limit erlaubt, wird nichts sofort gelöscht. Du kannst deine
    Dateien öffnen, herunterladen, verschieben und löschen; neue hinzufügen
    kannst du erst, wenn du unter dem Limit bist. Liegt das Konto 90 Tage nach
    dem Wechsel immer noch über seinem Limit, können wir seine Cloud-Ordner
    löschen, beginnend mit den am längsten nicht geänderten, bis es passt. Wir
    schreiben dir 30 und 7 Tage vorher.
  </p>

  <template v-if="ai_credits">
    <h2>Pile Commander AI und Credits</h2>
    <p>
      Pile Commander AI führt die KI-Aktionen der App aus — einen Ordner zusammenfassen, Namen vorschlagen, in Ordner sortieren, Ideen — mit einem Modell unserer Wahl, über unseren Server. Bezahlt wird mit Credits. Wer stattdessen einen eigenen Anbieter oder einen eigenen Agenten nutzt, zahlt hier nichts.
    </p>
    <p>
      Bezahltarife enthalten ein Kontingent an Credits für jeden Kalendermonat (UTC); die Mengen stehen auf der Seite <NuxtLink to="/pricing">Preise</NuxtLink>. Es wird am 1. erneuert, Reste werden nicht übertragen. Credit-Pakete werden separat und einmalig über Polar gekauft; das Startpaket gibt es einmal pro Konto, vor jedem anderen Credit-Kauf; gekaufte Credits verfallen nicht, solange das Konto besteht. Eine Aktion nutzt zuerst das Tarifkontingent, dann gekaufte Credits.
    </p>
    <p>
      Wie viele Credits eine Aktion braucht, hängt davon ab, wie viel sie sendet und empfängt; die App zeigt das Guthaben und jede Abbuchung. Credits haben keinen Geldwert, sind nicht übertragbar und verfallen, wenn das Konto gelöscht wird.
    </p>
    <p>
      Credit-Pakete werden nicht erstattet, außer wenn das Gesetz es verlangt. Wird die Zahlung für ein Paket erstattet oder zurückgebucht, werden seine Credits wieder abgezogen.
    </p>
    <p>
      KI-Vorschläge können falsch sein, und in deinen Ordnern ändert sich nichts, bis du es bestätigst. Wir können automatisierte oder übermäßige Nutzung begrenzen und das Modell hinter Pile Commander AI wechseln.
    </p>
  </template>

  <h2>Meldungen, Ausblenden und Entfernen</h2>
  <p>
    Wir moderieren nicht vorab. Angemeldete Besucher können eine
    Veröffentlichung in der App melden; anonyme Meldungen und
    Urheberrechtshinweise gehen an die Adresse auf der Seite
    <NuxtLink to="/support">Support</NuxtLink>.
  </p>
  <p>
    Meldungen von drei Konten, die älter als sieben Tage sind, blenden eine
    Hub-Karte aus, bis ein Moderator sie prüft, und der Besitzer bekommt eine
    E-Mail. Ein Ordner, den andere kopiert haben, braucht mehr Meldungen, und
    die Meldungen eines Kontos können höchstens drei Karten pro Woche
    ausblenden. Das Ausblenden einer Karte nimmt den öffentlichen Link nicht
    von selbst vom Netz: Wir machen einen Ordner privat, wenn sein Inhalt
    rechtswidrig ist oder ein Moderator entscheidet, dass er weg muss. Du
    kannst Einspruch einlegen, indem du an dieselbe Adresse schreibst.
  </p>

  <h2>Sperrung und Beendigung</h2>
  <p>
    Wir können eine Veröffentlichung ausblenden, einen Ordner privat machen
    oder ein Konto sperren, das gegen diese Bedingungen verstößt. Wiederholte
    Urheberrechtsverletzungen beenden das Konto. Du kannst jederzeit aufhören:
    Lösch einen Cloud-Ordner oder das ganze Konto in der App.
  </p>

  <h2>Verfügbarkeit und Änderungen</h2>
  <p>
    Der Cloud-Dienst gibt kein Verfügbarkeitsversprechen und ist kein
    Backup-Dienst – bewahre eine eigene Kopie von allem auf, was du nicht
    verlieren darfst. Genau deshalb funktioniert die App auf deinem Computer
    offline. Funktionen und Limits können sich ändern, während der Dienst
    wächst.
  </p>
  <p>
    Wir können diese Bedingungen ändern. Das Datum oben ändert sich, und bei
    wesentlichen Änderungen schreiben wir an die Adresse deines Kontos. Wer den
    Dienst danach weiter nutzt, stimmt zu.
  </p>

  <h2>Keine Gewährleistung, und was wir dir schulden</h2>
  <p>
    Der Dienst wird so bereitgestellt, wie er ist, ohne Gewährleistung
    jeglicher Art. Soweit gesetzlich zulässig, haften wir nicht für verlorene
    Daten, entgangenen Gewinn oder indirekte Schäden, und unsere Gesamthaftung
    ist auf das begrenzt, was du uns in den 12 Monaten vor dem Anspruch für den
    Dienst gezahlt hast. Nichts hiervon schränkt Verbraucherrechte ein, auf die
    dort, wo du lebst, nicht verzichtet werden kann.
  </p>

  <h2>Anwendbares Recht und Kontakt</h2>
  <p>
    Diese Bedingungen unterliegen dem Recht {{ governingLaw }}. Fragen:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Wie wir mit deinen
    Daten umgehen, steht auf einer eigenen Seite:
    <NuxtLink to="/privacy">Datenschutz</NuxtLink>.
  </p>
</template>
