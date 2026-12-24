<!-- The body of /terms in French: the same terms as TermsEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, governingLaw, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Pile Commander est un gestionnaire de fichiers et un espace créatif.
    L’app sur votre ordinateur fonctionne sans compte, et ces conditions ne
    régissent pas ce que vous y faites. Ce qui suit concerne le service cloud :
    les dossiers que vous conservez dans le cloud, les invitations, les liens
    publics, la publication facultative sur le Hub et les forfaits payants
    pour plus de place. Ce n’est pas un hébergeur de fichiers généraliste.
  </p>

  <h2>Qui nous sommes</h2>
  <p>
    Le service est exploité par <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>,
    établie dans {{ operatorLocation }}. Les questions sur ces conditions vont à
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Comptes</h2>
  <p>
    Vous vous inscrivez avec une adresse e-mail et un mot de passe, et vous
    confirmez l’adresse avant que le compte ne fonctionne. Nous l’utilisons
    aussi pour acheminer les invitations que vous envoyez et pour vous joindre
    au sujet de la modération. Vous devez avoir au moins 13 ans, et l’âge
    requis pour consentir au traitement de vos données là où vous vivez — dans
    une grande partie de l’UE, c’est 16 ans.
  </p>
  <p>
    Vous êtes responsable de ce que vous envoyez et des personnes que vous
    invitez. Ne partagez pas votre mot de passe. Vous pouvez supprimer le
    compte dans l’app ; elle vous demande d’abord de vous reconnecter. Nous
    pouvons suspendre un compte qui abuse du service ou de ces conditions.
  </p>

  <h2>Votre contenu</h2>
  <p>
    Ce que vous envoyez reste à vous. Pour faire fonctionner le service, vous
    nous autorisez à le stocker, à le servir aux personnes avec qui vous le
    partagez, à conserver les copies que nos prestataires détiennent dans
    leurs sauvegardes et — pour les dossiers publics uniquement — à générer
    des images d’aperçu afin que les visiteurs n’aient pas à récupérer vos
    originaux.
  </p>
  <p>
    Un dossier public est en direct : toute personne disposant du lien le voit
    tel qu’il est maintenant, et non une copie figée. Tant que « Autoriser les
    copies et les téléchargements .pile » est activé, les visiteurs peuvent
    copier ce dossier dans leur propre compte ou le télécharger en
    <code>.pile</code>. Retirer un dossier du Hub ne le rend pas privé — c’est
    un autre interrupteur, dans l’app.
  </p>

  <h2>Contenus interdits</h2>
  <p>
    Vous ne pouvez rien publier, partager ni lister sur le Hub qui soit illégal
    là où nous opérons, notamment (sans s’y limiter) : des contenus
    pédopornographiques ; des contenus qui exploitent ou mettent en danger des
    mineurs ; des contenus terroristes ; des logiciels malveillants ; des
    images intimes non consenties ; la divulgation d’informations personnelles
    dans le but de nuire (doxxing) ; ou du matériel qui porte atteinte au droit
    d’auteur, à la marque ou à d’autres droits d’autrui.
  </p>

  <h2>Abus du service</h2>
  <p>
    Le spam, l’hameçonnage et l’usage du Hub comme hébergement gratuit de
    fichiers pour des inconnus sont interdits. Il en va de même du
    contournement des limites : télécharger en masse les dossiers publics
    d’autrui, automatiser l’app pour éviter les quotas, les limites de débit
    ou le compteur d’usage raisonnable des liens publics, ou ouvrir des
    comptes supplémentaires dans le même but.
  </p>

  <h2>Limites et usage raisonnable</h2>
  <p>
    Free donne à un compte 100 Mo pour l’ensemble de ses dossiers cloud et de
    la corbeille ; un seul fichier jusqu’à 25 Mo ; et 3 publications sur le
    Hub. Les forfaits payants donnent plus de place, des fichiers plus gros et
    le Hub sans limite ; leurs chiffres figurent sur la page
    <NuxtLink to="/pricing">Tarifs</NuxtLink>. La diffusion d’un dossier
    public à des personnes avec lesquelles il n’est pas partagé est mesurée
    chaque mois par rapport à l’allocation du propriétaire, et les requêtes
    sont limitées en débit.
  </p>
  <p>
    Nous pouvons modifier ces chiffres à mesure que nous apprenons ce qu’ils
    devraient être. Nous ne verrouillerons ni ne supprimerons en silence ce que
    vous avez déjà envoyé.
  </p>

  <h2>Forfaits payants et facturation</h2>
  <p>
    Les forfaits payants sont des abonnements à plus de place dans le cloud,
    payés mensuellement ou annuellement à l’avance. Ils diffèrent par la place
    qu’ils donnent, non par ce que l’app sait faire. Les forfaits et leurs prix
    sont sur la page <NuxtLink to="/pricing">Tarifs</NuxtLink>.
  </p>
  <p>
    Les paiements sont gérés par Polar (Polar Software, Inc.), notre marchand
    officiel (merchant of record). Polar vous vend l’abonnement, débite votre
    moyen de paiement, ajoute ou inclut la taxe de vente ou la TVA de votre
    pays, et envoie les reçus ; ses conditions de vente s’appliquent à l’achat.
    Pour rattacher un paiement à votre compte, nous transmettons à Polar
    l’adresse e-mail de votre compte et un identifiant de compte interne.
  </p>
  <p>
    Un abonnement se renouvelle automatiquement à la fin de chaque période
    jusqu’à sa résiliation. Passer à un forfait plus grand prend effet
    immédiatement, et vous payez la différence pour le reste de la période en
    cours ; passer à un forfait plus petit prend effet au début de la période
    suivante.
  </p>
  <p>
    Si un paiement de renouvellement échoue, votre forfait reste actif pendant
    que Polar le retente, jusqu’à environ trois semaines, et vous pouvez
    mettre à jour le moyen de paiement dans le portail de facturation. Si le
    paiement ne passe toujours pas, l’abonnement prend fin et le compte repasse
    à Free.
  </p>
  <p>
    Si le prix de votre forfait change, nous vous écrivons au moins 30 jours
    avant que le nouveau prix ne s’applique à votre abonnement, et vous pouvez
    résilier avant.
  </p>

  <h2>Résiliation et remboursements</h2>
  <p>
    Vous pouvez résilier à tout moment dans le portail de facturation, vers
    lequel l’app renvoie. Le forfait reste actif jusqu’à la fin de la période
    payée ; ensuite le compte repasse à Free.
  </p>
  <p>
    Si un forfait payant ne vous convient pas, écrivez-nous dans les 14 jours
    suivant votre premier paiement et nous le remboursons intégralement. Les
    paiements suivants et les renouvellements ne sont pas remboursés, sauf
    lorsque la loi l’exige. Supprimer votre compte résilie aussitôt son
    abonnement ; la part inutilisée de la période n’est pas remboursée, hormis
    le remboursement sous 14 jours d’un premier paiement.
  </p>
  <p>
    Lorsqu’un compte passe à un forfait plus petit ou à Free et contient plus
    que la nouvelle limite, rien n’est supprimé tout de suite. Vous pouvez
    ouvrir, télécharger, déplacer et supprimer vos fichiers ; vous ne pouvez
    pas en ajouter de nouveaux tant que vous n’êtes pas repassé sous la limite.
    Si le compte dépasse encore sa limite 90 jours après le changement, nous
    pouvons supprimer ses dossiers cloud, en commençant par ceux modifiés il y
    a le plus longtemps, jusqu’à ce qu’il rentre dans la limite. Nous vous
    écrivons 30 jours et 7 jours avant.
  </p>

  <template v-if="ai_credits">
    <h2>Pile Commander AI et les crédits</h2>
    <p>
      Pile Commander AI exécute les actions IA de l’app — résumer un dossier, proposer des noms, trier dans des dossiers, trouver des idées — sur un modèle que nous choisissons, via notre serveur. Il est payé en crédits. Utiliser à la place votre propre fournisseur ou votre propre agent ne coûte rien ici.
    </p>
    <p>
      Les forfaits payants incluent une allocation de crédits pour chaque mois calendaire (UTC) ; les montants figurent sur la page <NuxtLink to="/pricing">Tarifs</NuxtLink>. L’allocation est renouvelée le 1er du mois, et ce qu’il en reste ne se reporte pas. Les packs de crédits s’achètent séparément, en une fois, via Polar ; le pack de démarrage est vendu une fois par compte, avant tout autre achat de crédits ; les crédits achetés n’expirent pas tant que le compte existe. Une action utilise d’abord l’allocation du forfait, puis les crédits achetés.
    </p>
    <p>
      Le nombre de crédits qu’une action consomme dépend de ce qu’elle envoie et reçoit ; l’app affiche le solde et chaque débit. Les crédits n’ont aucune valeur en argent, ne sont pas transférables et sont perdus à la suppression du compte.
    </p>
    <p>
      Les packs de crédits ne sont pas remboursés, sauf lorsque la loi l’exige. Si le paiement d’un pack est remboursé ou annulé, ses crédits sont repris.
    </p>
    <p>
      Les suggestions de l’IA peuvent être fausses, et rien dans vos dossiers ne change tant que vous ne l’avez pas confirmé. Nous pouvons limiter un usage automatisé ou excessif, et changer le modèle derrière Pile Commander AI.
    </p>
  </template>

  <h2>Signalements, masquage et retrait</h2>
  <p>
    Nous ne modérons pas à l’avance. Les visiteurs connectés peuvent signaler
    une publication depuis l’app ; les signalements anonymes et les
    notifications de droit d’auteur vont à l’adresse indiquée sur la page
    <NuxtLink to="/support">Assistance</NuxtLink>.
  </p>
  <p>
    Les signalements de trois comptes de plus de sept jours masquent une carte
    du Hub jusqu’à ce qu’un modérateur l’examine, et le propriétaire reçoit un
    e-mail. Un dossier que d’autres ont copié demande davantage de
    signalements, et les signalements d’un compte peuvent masquer au plus
    trois cartes par semaine. Masquer une carte ne retire pas à elle seule le
    lien public : nous rendons un dossier privé lorsque son contenu est illicite
    ou qu’un modérateur décide qu’il doit disparaître. Vous pouvez faire appel
    en écrivant à cette même adresse.
  </p>

  <h2>Suspension et résiliation</h2>
  <p>
    Nous pouvons masquer une publication, rendre un dossier privé ou suspendre
    un compte qui enfreint ces conditions. Une contrefaçon répétée du droit
    d’auteur met fin au compte. Vous pouvez arrêter quand vous voulez :
    supprimez un dossier cloud, ou le compte entier, dans l’app.
  </p>

  <h2>Disponibilité et modifications</h2>
  <p>
    Le service cloud ne comporte aucune promesse de disponibilité et n’est pas
    un service de sauvegarde — gardez votre propre copie de tout ce que vous ne
    pouvez pas perdre. L’app sur votre ordinateur fonctionne hors ligne
    précisément pour cette raison. Les fonctionnalités et les limites peuvent
    évoluer à mesure que le service grandit.
  </p>
  <p>
    Nous pouvons modifier ces conditions. La date en haut change, et pour tout
    changement important nous écrivons à l’adresse de votre compte. Continuer à
    utiliser le service ensuite vaut acceptation.
  </p>

  <h2>Absence de garantie, et ce que nous vous devons</h2>
  <p>
    Le service est fourni tel quel, sans garantie d’aucune sorte. Dans la
    mesure où la loi le permet, nous ne sommes pas responsables des données
    perdues, des manques à gagner ni des dommages indirects, et notre
    responsabilité totale est limitée à ce que vous nous avez payé pour le
    service au cours des 12 mois précédant la réclamation. Rien ici ne retire
    les droits des consommateurs auxquels on ne peut renoncer là où vous vivez.
  </p>

  <h2>Droit applicable et contact</h2>
  <p>
    Ces conditions sont régies par le droit {{ governingLaw }}. Questions :
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. La façon dont nous
    traitons vos données fait l’objet d’une page distincte :
    <NuxtLink to="/privacy">Confidentialité</NuxtLink>.
  </p>
</template>
