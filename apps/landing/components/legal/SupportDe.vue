<!-- The body of /support in German: the same page as SupportEn.vue -->
<script setup lang="ts">
const { abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Eine Adresse für alles:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> – Fragen zum Konto,
    Meldungen über Missbrauch, Urheberrechtshinweise und Sicherheitsmeldungen.
    Wir sind ein kleines Team, eine Antwort kann daher ein paar Werktage
    dauern; Urheberrechtshinweise und alles, was Minderjährige betrifft, ziehen
    wir vor.
  </p>

  <h2>Eine Veröffentlichung melden</h2>
  <p>
    Angemeldet nutzt du „Melden“ auf der Hub-Karte oder im veröffentlichten
    Ordner selbst. Das Formular nimmt bis zu 280 Zeichen, deine eigene
    Veröffentlichung kannst du nicht melden, und pro Konto sind höchstens 20
    Meldungen am Tag möglich.
  </p>
  <p>
    Ohne Anmeldung schreibst du an die Adresse oben. Gib die URL an
    (<code>/username/slug</code>), was daran nicht stimmt und wie wir dich
    erreichen.
  </p>

  <h2>Was nach einer Meldung passiert</h2>
  <p>
    Meldungen von drei Konten, die älter als sieben Tage sind, blenden die
    Hub-Karte und ihr Coverbild aus, bis ein Moderator sie prüft; der Besitzer
    und der Moderator bekommen eine E-Mail. Ein Ordner, den andere kopiert
    haben, braucht mehr Meldungen, und die Meldungen eines Kontos können
    höchstens drei Karten pro Woche ausblenden. Der öffentliche Link
    funktioniert weiter, bis ein Moderator den Ordner privat macht – das tun
    wir, wenn der Inhalt rechtswidrig ist. Besitzer können unter derselben
    Adresse Einspruch einlegen.
  </p>

  <h2>Urheberrecht (DMCA)</h2>
  <p>
    Schick einen Hinweis, der das Werk benennt, die URL der mutmaßlich
    rechtsverletzenden Veröffentlichung, deine Kontaktdaten, eine Erklärung,
    dass du in gutem Glauben davon ausgehst, dass die Nutzung nicht erlaubt
    ist, und eine Erklärung unter Strafandrohung für Meineid, dass du der
    Rechteinhaber oder zum Handeln für ihn berechtigt bist. Wir bemühen uns,
    Hinweise innerhalb von zwei Werktagen zu prüfen. Wiederholte Verletzungen
    können zur Schließung des Kontos führen. Wir können deinen Hinweis
    einschließlich deiner Kontaktdaten an die Person weitergeben, die das
    Material veröffentlicht hat.
  </p>

  <h2>Gegendarstellung</h2>
  <p>
    Haben wir etwas von dir entfernt oder ausgeblendet und hältst du das für
    einen Fehler oder eine Verwechslung, schreib an dieselbe Adresse mit:
  </p>
  <ul>
    <li>deiner Unterschrift, handschriftlich oder elektronisch;</li>
    <li>was entfernt wurde und wo es war (die URL vor der Entfernung);</li>
    <li>
      einer Erklärung unter Strafandrohung für Meineid, dass du in gutem
      Glauben davon ausgehst, dass es durch einen Fehler oder eine
      Verwechslung entfernt wurde;
    </li>
    <li>deinem Namen, deiner Anschrift und Telefonnummer;</li>
    <li>
      deiner Zustimmung zur Zuständigkeit des Bundesgerichts für den Bezirk
      deiner Anschrift – oder, wenn du außerhalb der USA bist, jedes Bezirks,
      in dem wir anzutreffen sind – und dazu, gerichtliche Zustellungen von
      der Person anzunehmen, die den Hinweis geschickt hat.
    </li>
  </ul>
  <p>
    Eine gültige Gegendarstellung leiten wir an den Beschwerdeführer weiter.
    Geht er nicht vor Gericht, können wir das Material nach 10 bis 14
    Werktagen wiederherstellen.
  </p>

  <h2>Hilfe zum Konto</h2>
  <ul>
    <li>
      <strong>Deine Dateien herausholen.</strong> „Exportieren“ im Teilen-Menü
      eines Ordners schreibt den ganzen Ordner – lokal oder in der Cloud – als
      <code>.pile</code>; im Browser landet die Datei in deinen Downloads. Der
      veröffentlichte Ordner von jemand anderem hat stattdessen
      „<code>.pile</code> herunterladen“, und nur solange sein Autor Kopien
      und <code>.pile</code>-Downloads erlaubt.
    </li>
    <li>
      <strong>Konto löschen.</strong> Das geht in der App, und sie bittet dich
      vorher, dich erneut anzumelden – eine alte Sitzung kann kein Konto
      löschen.
    </li>
    <li>
      <strong>Eine Einladung, die nicht ankam.</strong> Eine offene Einladung
      verfällt nach 14 Tagen; der Besitzer kann sie einfach erneut senden.
    </li>
    <li>
      <strong>An ein Limit stoßen.</strong> Free sind 100 MB für deine
      Cloud-Ordner und den Papierkorb zusammen, eine Datei bis 25 MB und 3
      Veröffentlichungen im Hub. Ein öffentlicher Link hat außerdem ein
      monatliches Fair-Use-Budget für das, was er an Besucher ausliefert.
      Details unter <NuxtLink to="/pricing">Preise</NuxtLink>.
    </li>
  </ul>

  <h2>Sicherheitsmeldungen</h2>
  <p>
    Einen Weg gefunden, etwas zu lesen oder zu ändern, was du nicht solltest?
    Schreib an <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> mit den
    Schritten, um es nachzustellen. Teste bitte mit deinem eigenen Konto und
    deinen eigenen Daten – nicht mit den Ordnern anderer – und gib uns die
    Chance, es zu beheben, bevor du es veröffentlichst.
  </p>
</template>
