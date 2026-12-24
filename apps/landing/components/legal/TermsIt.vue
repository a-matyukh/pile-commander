<!-- The body of /terms in Italian: the same terms as TermsEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, governingLaw, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Pile Commander è un file manager e uno spazio creativo. L’app sul tuo
    computer funziona senza account, e questi termini non regolano ciò che fai
    lì. Quanto segue riguarda il servizio cloud: le cartelle che conservi nel
    cloud, gli inviti, i link pubblici, la pubblicazione facoltativa
    sull’Hub e i piani a pagamento per avere più spazio. Non è un servizio di
    hosting di file generico.
  </p>

  <h2>Chi siamo</h2>
  <p>
    Il servizio è gestito da <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>,
    con sede in {{ operatorLocation }}. Le domande su questi termini vanno a
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Account</h2>
  <p>
    Ti registri con un indirizzo e-mail e una password, e confermi l’indirizzo
    prima che l’account funzioni. Lo usiamo anche per recapitare gli inviti
    che mandi e per contattarti riguardo alla moderazione. Devi avere almeno
    13 anni, e l’età richiesta per acconsentire al trattamento dei tuoi dati
    dove vivi — in gran parte dell’UE sono 16.
  </p>
  <p>
    Sei responsabile di ciò che carichi e di chi inviti. Non condividere la
    tua password. Puoi eliminare l’account nell’app; prima ti chiede di
    accedere di nuovo. Possiamo sospendere un account che abusa del servizio o
    di questi termini.
  </p>

  <h2>I tuoi contenuti</h2>
  <p>
    Ciò che carichi resta tuo. Per far funzionare il servizio ci autorizzi a
    conservarlo, a servirlo alle persone con cui lo condividi, a mantenere le
    copie che i nostri fornitori tengono nei backup e — solo per le cartelle
    pubbliche — a generare immagini di anteprima così che i visitatori non
    debbano scaricare i tuoi originali.
  </p>
  <p>
    Una cartella pubblica è in tempo reale: chiunque abbia il link la vede
    com’è adesso, non una copia congelata. Finché «Consenti copie e download
    .pile» è attivo, i visitatori possono copiare quella cartella nel proprio
    account o scaricarla come <code>.pile</code>. Togliere una cartella
    dall’Hub non la rende privata — è un altro interruttore, nell’app.
  </p>

  <h2>Contenuti vietati</h2>
  <p>
    Non puoi pubblicare, condividere o inserire nell’Hub nulla che sia illegale
    dove operiamo, tra cui (non solo): materiale pedopornografico; contenuti
    che sfruttano o mettono in pericolo minori; contenuti terroristici;
    malware; immagini intime non consensuali; la divulgazione di dati
    personali a scopo di danneggiare (doxxing); o materiale che viola il
    copyright, il marchio o altri diritti altrui.
  </p>

  <h2>Abuso del servizio</h2>
  <p>
    Sono vietati spam, phishing e l’uso dell’Hub come hosting gratuito di file
    per sconosciuti. Lo è anche aggirare i limiti: scaricare in massa le
    cartelle pubbliche altrui, automatizzare l’app per evitare quote, limiti
    di frequenza o il contatore di uso corretto sui link pubblici, o aprire
    account aggiuntivi allo stesso scopo.
  </p>

  <h2>Limiti e uso corretto</h2>
  <p>
    Free dà a un account 100 MB tra le sue cartelle cloud e il cestino; un
    singolo file fino a 25 MB; e 3 pubblicazioni sull’Hub. I piani a pagamento
    danno più spazio, file più grandi e l’Hub senza limiti; i loro numeri sono
    nella pagina <NuxtLink to="/pricing">Prezzi</NuxtLink>. Servire una cartella
    pubblica a persone con cui non è condivisa viene misurato ogni mese
    rispetto alla quota del proprietario, e le richieste hanno un limite di
    frequenza.
  </p>
  <p>
    Possiamo cambiare questi numeri man mano che capiamo quali dovrebbero
    essere. Non bloccheremo né elimineremo in silenzio ciò che hai già
    caricato.
  </p>

  <h2>Piani a pagamento e fatturazione</h2>
  <p>
    I piani a pagamento sono abbonamenti a più spazio nel cloud, pagati
    mensilmente o annualmente in anticipo. Si differenziano per lo spazio che
    danno, non per ciò che l’app sa fare. I piani e i loro prezzi sono nella
    pagina <NuxtLink to="/pricing">Prezzi</NuxtLink>.
  </p>
  <p>
    I pagamenti sono gestiti da Polar (Polar Software, Inc.), il nostro
    merchant of record. Polar ti vende l’abbonamento, addebita il tuo metodo di
    pagamento, aggiunge o include l’imposta sulle vendite o l’IVA del tuo
    paese e invia le ricevute; per l’acquisto valgono le sue condizioni di
    vendita. Per associare un pagamento al tuo account, passiamo a Polar
    l’indirizzo e-mail del tuo account e un ID account interno.
  </p>
  <p>
    Un abbonamento si rinnova automaticamente alla fine di ogni periodo finché
    non viene disdetto. Passare a un piano più grande ha effetto subito, e
    paghi la differenza per il resto del periodo in corso; passare a uno più
    piccolo ha effetto all’inizio del periodo successivo.
  </p>
  <p>
    Se un pagamento di rinnovo fallisce, il tuo piano resta mentre Polar lo
    ritenta, fino a circa tre settimane, e puoi aggiornare il metodo di
    pagamento nel portale di fatturazione. Se il pagamento ancora non va a
    buon fine, l’abbonamento termina e l’account passa a Free.
  </p>
  <p>
    Se il prezzo del tuo piano cambia, ti scriviamo almeno 30 giorni prima che
    il nuovo prezzo si applichi al tuo abbonamento, e puoi disdire prima.
  </p>

  <h2>Disdetta e rimborsi</h2>
  <p>
    Puoi disdire in qualsiasi momento nel portale di fatturazione, a cui
    rimanda l’app. Il piano resta fino alla fine del periodo pagato; poi
    l’account passa a Free.
  </p>
  <p>
    Se un piano a pagamento non fa per te, scrivici entro 14 giorni dal primo
    pagamento e lo rimborsiamo per intero. I pagamenti successivi e i rinnovi
    non vengono rimborsati, salvo dove la legge lo richieda. Eliminare il tuo
    account disdice subito il suo abbonamento; la parte inutilizzata del
    periodo non viene rimborsata, a parte il rimborso entro 14 giorni di un
    primo pagamento.
  </p>
  <p>
    Quando un account passa a un piano più piccolo o a Free e contiene più del
    nuovo limite, nulla viene eliminato subito. Puoi aprire, scaricare,
    spostare ed eliminare i tuoi file; non puoi aggiungerne di nuovi finché non
    sei sotto il limite. Se 90 giorni dopo il cambio l’account supera ancora il
    limite, possiamo eliminarne le cartelle cloud, cominciando da quelle
    modificate da più tempo, finché rientra. Ti scriviamo 30 giorni e 7
    giorni prima.
  </p>

  <template v-if="ai_credits">
    <h2>Pile Commander AI e i crediti</h2>
    <p>
      Pile Commander AI esegue le azioni IA dell’app — riassumere una cartella, suggerire nomi, ordinare in cartelle, idee — su un modello che scegliamo noi, tramite il nostro server. Si paga a crediti. Usare invece un tuo provider o un tuo agente qui non costa nulla.
    </p>
    <p>
      I piani a pagamento includono una quota di crediti per ogni mese di calendario (UTC); gli importi sono nella pagina <NuxtLink to="/pricing">Prezzi</NuxtLink>. La quota si rinnova il 1° del mese, e ciò che ne resta non si accumula. I pacchetti di crediti si acquistano separatamente, una tantum, tramite Polar; il pacchetto iniziale si vende una volta per account, prima di ogni altro acquisto di crediti; i crediti acquistati non scadono finché l’account esiste. Un’azione usa prima la quota del piano, poi i crediti acquistati.
    </p>
    <p>
      Quanti crediti richiede un’azione dipende da quanto invia e riceve; l’app mostra il saldo e ogni addebito. I crediti non hanno valore in denaro, non sono trasferibili e si perdono quando l’account viene eliminato.
    </p>
    <p>
      I pacchetti di crediti non vengono rimborsati, salvo dove la legge lo richieda. Se il pagamento di un pacchetto viene rimborsato o stornato, i suoi crediti vengono ritirati.
    </p>
    <p>
      I suggerimenti dell’IA possono essere sbagliati, e nulla nelle tue cartelle cambia finché non lo confermi. Possiamo limitare l’uso automatizzato o eccessivo, e cambiare il modello dietro Pile Commander AI.
    </p>
  </template>

  <h2>Segnalazioni, occultamento e rimozione</h2>
  <p>
    Non moderiamo in anticipo. I visitatori con accesso possono segnalare una
    pubblicazione dall’app; le segnalazioni anonime e le notifiche di copyright
    vanno all’indirizzo indicato nella pagina
    <NuxtLink to="/support">Assistenza</NuxtLink>.
  </p>
  <p>
    Le segnalazioni di tre account con più di sette giorni nascondono una
    scheda dell’Hub finché un moderatore non la esamina, e il proprietario
    riceve una e-mail. Una cartella che altri hanno copiato richiede più
    segnalazioni, e le segnalazioni di un account possono nascondere al
    massimo tre schede a settimana. Nascondere una scheda non toglie da sola il
    link pubblico: rendiamo privata una cartella quando il suo contenuto è
    illecito o un moderatore decide che deve sparire. Puoi fare ricorso
    scrivendo allo stesso indirizzo.
  </p>

  <h2>Sospensione e cessazione</h2>
  <p>
    Possiamo nascondere una pubblicazione, rendere privata una cartella o
    sospendere un account che viola questi termini. Violazioni ripetute del
    copyright pongono fine all’account. Puoi smettere quando vuoi: elimina una
    cartella cloud, o l’intero account, nell’app.
  </p>

  <h2>Disponibilità e modifiche</h2>
  <p>
    Il servizio cloud non comporta alcuna promessa di disponibilità e non è un
    servizio di backup — tieni una tua copia di tutto ciò che non puoi
    perdere. L’app sul tuo computer funziona offline proprio per questo. Le
    funzionalità e i limiti possono cambiare man mano che il servizio cresce.
  </p>
  <p>
    Possiamo modificare questi termini. La data in alto cambia, e per ogni
    modifica rilevante scriviamo all’indirizzo del tuo account. Continuare a
    usare il servizio dopo equivale ad accettazione.
  </p>

  <h2>Nessuna garanzia, e ciò che ti dobbiamo</h2>
  <p>
    Il servizio è fornito così com’è, senza garanzie di alcun tipo. Nei limiti
    consentiti dalla legge, non siamo responsabili di dati persi, mancati
    guadagni o danni indiretti, e la nostra responsabilità complessiva è
    limitata a quanto ci hai pagato per il servizio nei 12 mesi precedenti la
    richiesta. Nulla qui toglie i diritti dei consumatori a cui non si può
    rinunciare dove vivi.
  </p>

  <h2>Legge applicabile e contatti</h2>
  <p>
    Questi termini sono regolati dalla legge {{ governingLaw }}. Domande:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Il modo in cui
    trattiamo i tuoi dati è in una pagina a parte:
    <NuxtLink to="/privacy">Privacy</NuxtLink>.
  </p>
</template>
