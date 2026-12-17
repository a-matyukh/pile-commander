<!-- The body of /support in Italian: the same page as SupportEn.vue -->
<script setup lang="ts">
const { abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Un solo indirizzo per tutto:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> — domande
    sull’account, segnalazioni di abuso, notifiche di copyright e segnalazioni
    di sicurezza. Siamo un piccolo team, quindi una risposta può richiedere
    qualche giorno lavorativo; le notifiche di copyright e tutto ciò che
    riguarda un minore hanno la precedenza.
  </p>

  <h2>Segnalare una pubblicazione</h2>
  <p>
    Dopo aver effettuato l’accesso, usa «Segnala» sulla scheda dell’Hub o sulla
    cartella pubblicata stessa. Il modulo accetta fino a 280 caratteri, non puoi
    segnalare una tua pubblicazione, e ogni account è limitato a 20 segnalazioni
    al giorno.
  </p>
  <p>
    Senza accesso, scrivi all’indirizzo qui sopra. Indica l’URL
    (<code>/username/slug</code>), cosa non va e come possiamo contattarti.
  </p>

  <h2>Cosa succede dopo una segnalazione</h2>
  <p>
    Le segnalazioni di tre account con più di sette giorni nascondono la scheda
    dell’Hub e la sua immagine di copertina finché un moderatore non la
    esamina; il proprietario riceve una e-mail quando succede, e il moderatore
    pure. Una cartella che altri hanno copiato richiede più segnalazioni, e le
    segnalazioni di un account possono nascondere al massimo tre schede a
    settimana. Il link pubblico continua a funzionare finché un moderatore non
    rende privata la cartella, cosa che facciamo quando il contenuto è illecito.
    I proprietari possono fare ricorso allo stesso indirizzo.
  </p>

  <h2>Copyright (DMCA)</h2>
  <p>
    Invia una notifica che identifichi l’opera, l’URL della pubblicazione che
    si presume violi i diritti, i tuoi recapiti, una dichiarazione in cui affermi
    in buona fede che l’uso non è autorizzato, e una dichiarazione, sotto
    pena di falsa testimonianza, che sei il titolare dei diritti o autorizzato
    ad agire per suo conto. Puntiamo a esaminare le notifiche entro due giorni
    lavorativi. Violazioni ripetute possono portare alla chiusura
    dell’account. Possiamo inoltrare la tua notifica, recapiti compresi, alla
    persona che ha pubblicato il materiale.
  </p>

  <h2>Contro-notifica</h2>
  <p>
    Se abbiamo rimosso o nascosto qualcosa di tuo e ritieni che sia stato un
    errore o un’identificazione sbagliata, scrivi allo stesso indirizzo
    allegando:
  </p>
  <ul>
    <li>la tua firma, fisica o elettronica;</li>
    <li>
      cosa è stato rimosso e dove si trovava (l’URL che aveva prima di essere
      rimosso);
    </li>
    <li>
      una dichiarazione, sotto pena di falsa testimonianza, in cui affermi in
      buona fede che è stato rimosso per errore o per un’identificazione
      sbagliata;
    </li>
    <li>il tuo nome, indirizzo e numero di telefono;</li>
    <li>
      il tuo consenso alla giurisdizione del tribunale federale del distretto
      del tuo indirizzo — o, se ti trovi fuori dagli Stati Uniti, di qualsiasi
      distretto in cui possiamo essere reperiti — e che accetterai la notifica
      degli atti da parte della persona che ha inviato la notifica.
    </li>
  </ul>
  <p>
    Inoltriamo una contro-notifica valida al denunciante. Se non si rivolge a
    un tribunale, possiamo ripristinare il materiale entro 10-14 giorni
    lavorativi.
  </p>

  <h2>Aiuto con l’account</h2>
  <ul>
    <li>
      <strong>Recuperare i tuoi file.</strong> Esporta, nel menu Condividi di
      una cartella, scrive l’intera cartella — locale o cloud — in un file
      <code>.pile</code>; nel browser va nei tuoi download. La cartella
      pubblicata da qualcun altro ha invece Scarica <code>.pile</code>, e solo
      finché il suo autore consente copie e download <code>.pile</code>.
    </li>
    <li>
      <strong>Eliminare l’account.</strong> Si fa nell’app, che ti chiede prima
      di accedere di nuovo — una sessione scaduta non può eliminare un account.
    </li>
    <li>
      <strong>Un invito rimasto senza esito.</strong> Un invito in sospeso
      scade dopo 14 giorni; il proprietario può semplicemente inviarlo di
      nuovo.
    </li>
    <li>
      <strong>Hai raggiunto un limite.</strong> Free significa 100 MB tra le
      tue cartelle cloud e il cestino, un file fino a 25 MB, e 3 pubblicazioni
      sull’Hub. Un link pubblico ha anche un budget mensile di uso corretto per
      ciò che serve ai visitatori. Dettagli in
      <NuxtLink to="/pricing">Prezzi</NuxtLink>.
    </li>
  </ul>

  <h2>Segnalazioni di sicurezza</h2>
  <p>
    Hai trovato un modo per leggere o modificare ciò che non dovresti? Scrivi a
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> con i passaggi per
    riprodurlo. Prova, per favore, sul tuo account e con i tuoi dati — non
    sulle cartelle di altri — e dacci la possibilità di correggere prima di
    pubblicare.
  </p>
</template>
