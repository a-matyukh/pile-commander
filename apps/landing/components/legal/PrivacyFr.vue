<!-- The body of /privacy in French: the same page as PrivacyEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    L’app sur votre ordinateur n’a besoin d’aucun compte et ne nous envoie
    rien. Cette page concerne le service cloud : ce que nous conservons une
    fois que vous êtes inscrit, où cela se trouve, et comment le faire
    disparaître.
  </p>

  <h2>Qui est responsable</h2>
  <p>
    <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>, établie dans {{ operatorLocation }}, décide de ce qui est
    collecté ici et pourquoi. Questions, demandes, réclamations :
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Ce que nous conservons</h2>
  <ul>
    <li>
      <strong>Votre compte</strong> — adresse e-mail, mot de passe (haché ; le
      système de connexion le détient, nous ne le voyons jamais), nom
      d’utilisateur et nom affiché si vous les définissez.
    </li>
    <li>
      <strong>Ce que vous mettez dans les dossiers cloud</strong> — fichiers,
      notes, encre, connecteurs, noms et attributs de fichiers.
    </li>
    <li>
      <strong>Le partage</strong> — les adresses e-mail que vous saisissez dans
      une invitation (une invitation en attente expire au bout de 14 jours), et
      qui est membre de quoi, avec son rôle.
    </li>
    <li>
      <strong>Les publications du Hub</strong> — slug, description, étiquettes,
      l’image de couverture que vous envoyez, et le nombre de fois que le
      dossier a été copié par d’autres.
    </li>
    <li>
      <strong>Les signalements</strong> — qui a signalé quelle publication et
      le texte qu’il a écrit. Visibles par les modérateurs, pas par les autres
      visiteurs.
    </li>
    <li>
      <strong>L’usage du produit</strong> — quand un envoi vers le cloud
      démarre, se bloque ou se termine, et quand vous atteignez un plafond de
      stockage ou de taille de fichier : tailles, nombres de fichiers, types de
      fichiers, et ce que vous saisissez dans la zone de texte libre de ces
      écrans. C’est ainsi que les chiffres de 100 Mo et de 25 Mo sont décidés
      sans sondage.
    </li>
    <li>
      <strong>Le comptage</strong> — par jour, le nombre d’octets servis depuis
      vos dossiers publics à des personnes avec lesquelles ils ne sont pas
      partagés, et les octets que votre compte télécharge depuis les dossiers
      publics d’autrui.
    </li>
    <li>
      <strong>Les enregistrements techniques</strong> — journaux de serveur et
      compteurs qui appliquent les limites de débit, indexés par adresse IP.
      La part d’usage raisonnable d’un lien public est comptée par adresse IPv4
      ou par /64 en IPv6.
    </li>
    <li>
      <strong>La facturation</strong> — si vous achetez un forfait payant : le
      forfait, mensuel ou annuel, son état (actif, paiement échoué, résilié),
      la fin de la période en cours, et l’identifiant de votre abonnement chez
      Polar. Nous journalisons aussi les événements de facturation que Polar
      nous envoie : leur type et leur heure, l’abonnement, son état et le
      produit. Les données de carte vont à Polar et à Stripe ; nous ne les
      voyons jamais.
    </li>
    <li>
      <strong>Les retours</strong> — si vous envoyez un message depuis l’app,
      nous gardons l’e-mail, la catégorie (bug, idée ou autre), le message et
      les captures d’écran que vous joignez (jusqu’à cinq), afin de pouvoir le
      lire et vous répondre.
    </li>
    <li v-if="ai_credits">
      <strong>Pile Commander AI</strong> — votre solde de crédits et un journal des attributions, achats et débits : pour chaque requête IA, le modèle, le nombre de jetons et le coût. Nous ne gardons ni ce qu’une requête a envoyé ni la réponse.
    </li>
  </ul>

  <h2>Où cela est conservé</h2>
  <p>
    La base de données et le système de connexion tournent sur Supabase en
    Irlande (<code>eu-west-1</code>). Les fichiers de vos dossiers cloud se
    trouvent dans un bucket Backblaze B2 privé dans l’Union européenne
    (<code>eu-central-003</code>, Pays-Bas) et ne sont servis que par des liens que nous
    signons pour un lecteur à la fois. Les captures d’écran jointes à un
    message de retour restent dans le même projet Supabase irlandais que le
    message, pas dans ce bucket.
  </p>

  <h2>Qui d’autre le traite</h2>
  <ul>
    <li>Supabase — base de données, comptes, mises à jour en direct et captures d’écran des retours (Irlande).</li>
    <li>Backblaze B2 — stockage des fichiers (Union européenne).</li>
    <li>
      Cloudflare — le Worker sur <code>files.pile-commander.net</code>, par lequel vos fichiers sont téléchargés (et, jusqu’à 95 Mo, envoyés) : il vérifie notre lien signé, lit le fichier dans le bucket privé et peut garder une copie dans le cache périphérique de Cloudflare jusqu’à un an pour accélérer les ouvertures répétées. Une copie en cache n’est remise que contre un lien valide. Cloudflare exécute aussi la vérification anti-robot (Turnstile) à l’inscription.
    </li>
    <li>Render — le serveur d’API.</li>
    <li>Vercel — hébergement de l’app et de ce site, et statistiques de visites de ce site.</li>
    <li>Plunk — e-mails de connexion, d’invitation et de modération.</li>
    <li>
      Polar — le marchand officiel (merchant of record) des forfaits payants :
      paiement, règlements, taxe de vente et TVA, reçus et portail de
      facturation. Quand vous lancez un paiement, nous lui transmettons
      l’adresse e-mail de votre compte et un identifiant de compte interne ;
      ce que vous saisissez lors du paiement va directement à Polar. Polar
      traite les cartes via Stripe, et sa propre politique de confidentialité
      couvre ces données.
    </li>
    <li>
      Have I Been Pwned — quand un mot de passe est défini ou utilisé pour se
      connecter, le système de connexion y envoie les cinq premiers caractères
      de son empreinte SHA-1 afin de rejeter les mots de passe connus pour avoir
      fuité. Le mot de passe lui-même n’est pas envoyé.
    </li>
    <li v-if="ai_credits">
      Fireworks AI — fait tourner le modèle derrière Pile Commander AI (États-Unis). Quand vous l’utilisez, ce dont une action a besoin — noms de fichiers et de dossiers, texte des notes et images réduites à 512 px — passe par notre serveur jusqu’à Fireworks pour produire la réponse. Si vous configurez plutôt votre propre fournisseur d’IA, l’app lui envoie directement la même chose. Rétention zéro : ni nous ni Fireworks ne conservons les requêtes ni les réponses — elles ne sont écrites ni dans des journaux ni sur disque. Pour répondre plus vite, Fireworks peut garder en mémoire, jusqu’à 24 heures, un cache haché du début d’une requête, utilisé uniquement pour notre compte.
    </li>
  </ul>
  <p>
    Ce site compte les visites avec Vercel Web Analytics : la page ouverte, le
    site d’où vous venez, votre pays, votre navigateur, votre système
    d’exploitation et le type d’appareil. Il ne dépose aucun cookie et ne vous
    suit pas sur d’autres sites ; une visite est reconnue par une empreinte de
    la requête que Vercel supprime en moins d’un jour. L’app elle-même n’a
    aucune analyse d’audience. Il n’y a aucun traceur publicitaire sur ce site
    ni dans l’app, et nous ne vendons rien à personne.
  </p>

  <h2>Ce que voient les autres</h2>
  <p>
    Un dossier cloud privé est visible par vous et par les personnes avec qui
    vous le partagez. Un lien public non listé est visible par toute personne
    qui a l’URL, en direct, à mesure que vous continuez à écrire. Une
    publication du Hub est visible dans la galerie publique, avec votre nom
    d’utilisateur et votre nom affiché. Les signalements ne sont pas montrés
    aux autres visiteurs.
  </p>
  <p>
    Deux points sont faciles à manquer. Toutes les personnes qui partagent un
    dossier avec vous peuvent voir l’adresse e-mail de chacune des autres, la
    vôtre comprise. Et les images d’aperçu ne sont générées que pour les
    dossiers publics — un dossier privé n’est jamais traité sur nos serveurs.
  </p>

  <h2>Cookies et stockage du navigateur</h2>
  <p>
    L’app garde votre session de connexion dans votre navigateur pour que vous
    ne vous connectiez pas deux fois par jour. Ce site dépose un seul cookie,
    pour le réglage clair/sombre. Aucun cookie tiers, aucun pixel de suivi.
  </p>

  <h2>Combien de temps nous le conservons</h2>
  <ul>
    <li>
      Corbeille : les lignes sont supprimées définitivement 30 jours après
      votre suppression ; les fichiers correspondants sont effacés du stockage
      un jour ou deux plus tard, ce qui est aussi la fenêtre pour annuler une
      suppression accidentelle.
    </li>
    <li>Invitations en attente : 14 jours, puis la ligne disparaît.</li>
    <li>
      Au-delà de la limite d’un forfait : si un compte dépasse encore sa limite
      90 jours après être passé à un forfait plus petit ou à Free, ses dossiers
      cloud peuvent être supprimés, en commençant par ceux modifiés il y a le
      plus longtemps, jusqu’à ce qu’il rentre dans la limite. Nous vous
      écrivons 30 jours et 7 jours avant.
    </li>
    <li>
      Supprimer un dossier cloud supprime ce qu’il contient. Supprimer votre
      compte (dans l’app, après une nouvelle connexion) supprime le compte et
      tout ce qui s’y rattache, y compris les enregistrements d’usage et les
      compteurs de comptage.
    </li>
    <li>
      Journaux de serveur : une courte fenêtre opérationnelle. Les sauvegardes
      chez nos prestataires durent un peu plus longtemps.
    </li>
    <li>
      Messages de retour : les captures d’écran 90 jours, le message lui-même
      un an au plus. Supprimer votre compte supprime aussi les messages envoyés
      depuis son adresse e-mail, et nous les supprimons plus tôt si vous le
      demandez.
    </li>
    <li>
      Facturation : votre forfait et les détails de l’abonnement vivent aussi
      longtemps que le compte. Le journal des événements de facturation ne
      contient ni carte ni coordonnées et reste après la suppression du compte,
      pour la comptabilité et les remboursements. Polar conserve ses
      enregistrements de paiement aussi longtemps que le droit fiscal et
      comptable l’exige.
    </li>
    <li v-if="ai_credits">
      Pile Commander AI : le solde et le journal vivent aussi longtemps que le compte.
    </li>
  </ul>

  <h2>Vos choix</h2>
  <p>
    Vous pouvez lire et corriger votre profil dans l’app, exporter un dossier
    entier en <code>.pile</code>, supprimer un dossier cloud, et supprimer le
    compte lui-même. Pour tout ce que vous ne pouvez pas faire depuis l’app —
    une copie de ce que nous détenons, une correction, une opposition, ou une
    suppression dont vous voulez la confirmation — écrivez à
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Si vous êtes dans
    l’UE ou au Royaume-Uni, vous avez aussi le droit d’introduire une
    réclamation auprès de votre autorité de protection des données.
  </p>

  <h2>Enfants</h2>
  <p>
    Le service n’est pas destiné aux moins de 13 ans, et là où la loi locale
    fixe un âge plus élevé pour consentir au traitement des données, cet âge
    s’applique. Si nous apprenons qu’un compte appartient à une personne plus
    jeune, nous le supprimons.
  </p>

  <h2>Sécurité</h2>
  <p>
    L’accès est appliqué dans la base de données elle-même, ligne par ligne, et
    pas seulement dans l’app. Le bucket de fichiers est privé : les
    téléchargements passent par des liens qui expirent (15 minutes par défaut),
    et les mots de passe sont gérés par le système de connexion, jamais
    conservés par nous. Si vous trouvez une faille, la page
    <NuxtLink to="/support">Assistance</NuxtLink> dit où écrire.
  </p>

  <h2>Modifications</h2>
  <p>
    Quand cette page change, la date en haut change avec elle. Pour tout
    changement important, nous écrivons à l’adresse de votre compte.
  </p>
</template>
