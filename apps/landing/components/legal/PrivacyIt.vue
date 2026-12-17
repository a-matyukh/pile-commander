<!-- The body of /privacy in Italian: the same page as PrivacyEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    L’app sul tuo computer non richiede un account e non ci invia nulla. Questa
    pagina riguarda il servizio cloud: cosa conserviamo una volta che ti sei
    registrato, dove si trova e come farlo sparire.
  </p>

  <h2>Chi è responsabile</h2>
  <p>
    <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>, con sede in {{ operatorLocation }}, decide cosa viene
    raccolto qui e perché. Domande, richieste, reclami:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Cosa conserviamo</h2>
  <ul>
    <li>
      <strong>Il tuo account</strong> — indirizzo e-mail, password (cifrata con
      hash; la detiene il sistema di accesso, noi non la vediamo mai), nome
      utente e nome visualizzato se li imposti.
    </li>
    <li>
      <strong>Ciò che metti nelle cartelle cloud</strong> — file, note,
      inchiostro, connettori, nomi e attributi dei file.
    </li>
    <li>
      <strong>La condivisione</strong> — gli indirizzi e-mail che digiti in un
      invito (un invito in sospeso scade dopo 14 giorni), e chi è membro di
      cosa, con il suo ruolo.
    </li>
    <li>
      <strong>Le pubblicazioni sull’Hub</strong> — slug, descrizione, tag,
      l’immagine di copertina che carichi, e quante volte la cartella è stata
      copiata da altri.
    </li>
    <li>
      <strong>Le segnalazioni</strong> — chi ha segnalato quale pubblicazione e
      il testo che ha scritto. Visibili ai moderatori, non agli altri
      visitatori.
    </li>
    <li>
      <strong>Come viene usato il prodotto</strong> — quando un caricamento nel
      cloud parte, si blocca o finisce, e quando raggiungi un limite di spazio
      o di dimensione dei file: dimensioni, numero di file, tipi di file, e
      ciò che scrivi nella casella di testo libero di quelle schermate. È così
      che i numeri di 100 MB e 25 MB vengono decisi senza un sondaggio.
    </li>
    <li>
      <strong>Il conteggio</strong> — al giorno, il numero di byte serviti dalle
      tue cartelle pubbliche a persone con cui non sono condivise, e i byte che
      il tuo account scarica dalle cartelle pubbliche di altri.
    </li>
    <li>
      <strong>Le registrazioni tecniche</strong> — log del server e contatori
      che applicano i limiti di frequenza, associati all’indirizzo IP. La quota
      di uso corretto su un link pubblico viene contata per indirizzo IPv4 o
      per /64 in IPv6.
    </li>
    <li>
      <strong>La fatturazione</strong> — se acquisti un piano a pagamento: il
      piano, mensile o annuale, il suo stato (attivo, pagamento fallito,
      disdetto), la fine del periodo in corso, e l’identificativo del tuo
      abbonamento presso Polar. Registriamo anche gli eventi di fatturazione
      che Polar ci invia: tipo e ora, l’abbonamento, il suo stato e il
      prodotto. I dati della carta vanno a Polar e Stripe; noi non li vediamo
      mai.
    </li>
    <li>
      <strong>I commenti</strong> — se invii un messaggio dall’app, conserviamo
      l’e-mail, la categoria (bug, idea o altro), il messaggio e gli
      screenshot che alleghi (fino a cinque), così da poterlo leggere e
      risponderti.
    </li>
    <li v-if="ai_credits">
      <strong>Pile Commander AI</strong> — il tuo saldo di crediti e un registro di assegnazioni, acquisti e addebiti: per ogni richiesta IA, il modello, il numero di token e il costo. Non conserviamo ciò che una richiesta ha inviato né la risposta.
    </li>
  </ul>

  <h2>Dove viene conservato</h2>
  <p>
    Il database e il sistema di accesso girano su Supabase in Irlanda
    (<code>eu-west-1</code>). I file delle tue cartelle cloud stanno in un
    bucket Backblaze B2 privato nell’Unione Europea
    (<code>eu-central-003</code>, Paesi Bassi) e vengono serviti solo
    tramite link che firmiamo per un lettore alla volta. Gli screenshot
    allegati a un messaggio di commento restano nello stesso progetto
    Supabase irlandese del messaggio, non in quel bucket.
  </p>

  <h2>Chi altro lo tratta</h2>
  <ul>
    <li>Supabase — database, account, aggiornamenti in tempo reale e screenshot dei commenti (Irlanda).</li>
    <li>Backblaze B2 — archiviazione dei file (Unione Europea).</li>
    <li>
      Cloudflare — il Worker su <code>files.pile-commander.net</code>, attraverso cui i tuoi file vengono scaricati (e, fino a 95 MB, caricati): controlla il nostro link firmato, legge il file dal bucket privato e può tenere una copia nella cache periferica di Cloudflare fino a un anno per rendere più rapide le aperture ripetute. Una copia in cache viene consegnata solo con un link valido. Cloudflare esegue anche la verifica anti-robot (Turnstile) alla registrazione.
    </li>
    <li>Render — il server API.</li>
    <li>Vercel — hosting dell’app e di questo sito, e statistiche delle visite di questo sito.</li>
    <li>Plunk — e-mail di accesso, di invito e di moderazione.</li>
    <li>
      Polar — il merchant of record dei piani a pagamento: pagamento,
      incassi, imposta sulle vendite e IVA, ricevute e portale di
      fatturazione. Quando avvii un pagamento, gli passiamo l’indirizzo
      e-mail del tuo account e un ID account interno; ciò che inserisci al
      pagamento va direttamente a Polar. Polar elabora le carte tramite
      Stripe, e la sua informativa sulla privacy copre quei dati.
    </li>
    <li>
      Have I Been Pwned — quando una password viene impostata o usata per
      accedere, il sistema di accesso vi invia i primi cinque caratteri del suo
      hash SHA-1 per rifiutare le password note perché trapelate. La password
      in sé non viene inviata.
    </li>
    <li v-if="ai_credits">
      Fireworks AI — esegue il modello dietro Pile Commander AI (Stati Uniti). Quando lo usi, ciò che serve a un’azione — nomi di file e cartelle, testo delle note e immagini ridotte a 512 px — passa dal nostro server a Fireworks per produrre la risposta. Se invece configuri un tuo provider di IA, l’app gli invia lo stesso direttamente. Conservazione zero: né noi né Fireworks conserviamo le richieste o le risposte — non vengono scritte nei log né su disco. Per rispondere più in fretta, Fireworks può tenere in memoria, fino a 24 ore, una cache con hash dell’inizio di una richiesta, usata solo per il nostro account.
    </li>
  </ul>
  <p>
    Questo sito conta le visite con Vercel Web Analytics: la pagina aperta, il
    sito da cui provieni, il tuo paese, browser, sistema operativo e tipo di
    dispositivo. Non imposta cookie e non ti segue su altri siti; una visita
    viene riconosciuta da un hash della richiesta che Vercel scarta entro un
    giorno. L’app in sé non ha analisi. Non ci sono tracker pubblicitari né su
    questo sito né nell’app, e non vendiamo nulla a nessuno.
  </p>

  <h2>Cosa vedono gli altri</h2>
  <p>
    Una cartella cloud privata è visibile a te e alle persone con cui la
    condividi. Un link pubblico non in elenco è visibile a chiunque abbia
    l’URL, in tempo reale, mentre continui a scrivere. Una pubblicazione
    sull’Hub è visibile nella galleria pubblica, con il tuo nome utente e il
    tuo nome visualizzato. Le segnalazioni non sono mostrate agli altri
    visitatori.
  </p>
  <p>
    Due cose sono facili da non notare. Tutte le persone che condividono una
    cartella con te possono vedere l’indirizzo e-mail di ognuna delle altre, il
    tuo compreso. E le immagini di anteprima vengono generate solo per le
    cartelle pubbliche — una privata non viene mai elaborata sui nostri
    server.
  </p>

  <h2>Cookie e archivio del browser</h2>
  <p>
    L’app conserva la tua sessione di accesso nel browser così non accedi due
    volte al giorno. Questo sito memorizza un solo cookie, per l’impostazione
    chiaro/scuro. Nessun cookie di terze parti, nessun pixel di tracciamento.
  </p>

  <h2>Per quanto tempo lo conserviamo</h2>
  <ul>
    <li>
      Cestino: le righe vengono rimosse definitivamente 30 giorni dopo
      l’eliminazione; i file corrispondenti vengono cancellati dall’archivio
      uno o due giorni dopo, che è anche la finestra per annullare
      un’eliminazione accidentale.
    </li>
    <li>Inviti in sospeso: 14 giorni, poi la riga sparisce.</li>
    <li>
      Oltre il limite di un piano: se un account supera ancora il limite 90
      giorni dopo il passaggio a un piano più piccolo o a Free, le sue cartelle
      cloud possono essere eliminate, cominciando da quelle modificate da più
      tempo, finché rientra. Ti scriviamo 30 giorni e 7 giorni prima.
    </li>
    <li>
      Eliminare una cartella cloud elimina ciò che contiene. Eliminare il tuo
      account (nell’app, dopo un nuovo accesso) rimuove l’account e tutto ciò
      che vi è collegato, compresi i registri d’uso e i contatori.
    </li>
    <li>
      Log del server: una breve finestra operativa. I backup presso i nostri
      fornitori durano un po’ di più.
    </li>
    <li>
      Messaggi di commento: gli screenshot per 90 giorni, il messaggio stesso
      per un anno al massimo. Eliminare il tuo account elimina anche i messaggi
      inviati dal suo indirizzo e-mail, e li eliminiamo prima se lo chiedi.
    </li>
    <li>
      Fatturazione: il tuo piano e i dettagli dell’abbonamento durano quanto
      l’account. Il registro degli eventi di fatturazione non contiene carte né
      recapiti e resta dopo l’eliminazione dell’account, per contabilità e
      rimborsi. Polar conserva i suoi registri dei pagamenti finché lo
      richiedono le leggi fiscali e contabili.
    </li>
    <li v-if="ai_credits">
      Pile Commander AI: il saldo e il registro durano quanto l’account.
    </li>
  </ul>

  <h2>Le tue scelte</h2>
  <p>
    Puoi leggere e correggere il tuo profilo nell’app, esportare un’intera
    cartella come <code>.pile</code>, eliminare una cartella cloud ed eliminare
    l’account stesso. Per tutto ciò che non puoi fare dall’app — una copia di
    ciò che conserviamo, una correzione, un’opposizione o un’eliminazione di
    cui vuoi la conferma — scrivi a
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Se ti trovi nell’UE
    o nel Regno Unito hai anche il diritto di presentare reclamo alla tua
    autorità per la protezione dei dati.
  </p>

  <h2>Minori</h2>
  <p>
    Il servizio non è pensato per chi ha meno di 13 anni, e dove la legge
    locale fissa un’età più alta per acconsentire al trattamento dei dati,
    vale quell’età. Se veniamo a sapere che un account appartiene a una persona
    più giovane, lo eliminiamo.
  </p>

  <h2>Sicurezza</h2>
  <p>
    L’accesso è applicato nel database stesso, riga per riga, e non solo
    nell’app. Il bucket dei file è privato: i download passano da link che
    scadono (15 minuti per impostazione predefinita), e le password sono
    gestite dal sistema di accesso, mai conservate da noi. Se trovi una falla,
    la pagina <NuxtLink to="/support">Assistenza</NuxtLink> dice dove scrivere.
  </p>

  <h2>Modifiche</h2>
  <p>
    Quando questa pagina cambia, cambia con lei la data in alto. Per ogni
    modifica rilevante scriviamo all’indirizzo del tuo account.
  </p>
</template>
