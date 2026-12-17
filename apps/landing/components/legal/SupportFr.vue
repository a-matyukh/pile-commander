<!-- The body of /support in French: the same page as SupportEn.vue -->
<script setup lang="ts">
const { abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Une seule adresse pour tout :
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> — questions sur le
    compte, signalements d’abus, notifications de droit d’auteur et
    signalements de sécurité. Nous sommes une petite équipe, une réponse peut
    donc prendre quelques jours ouvrés ; les notifications de droit d’auteur
    et tout ce qui concerne un mineur passent en priorité.
  </p>

  <h2>Signaler une publication</h2>
  <p>
    Connecté, utilisez « Signaler » sur la carte du Hub ou sur le dossier
    publié lui-même. Le formulaire accepte jusqu’à 280 caractères, vous ne
    pouvez pas signaler votre propre publication, et chaque compte est limité
    à 20 signalements par jour.
  </p>
  <p>
    Sans être connecté, écrivez à l’adresse ci-dessus. Indiquez l’URL
    (<code>/username/slug</code>), ce qui ne va pas, et comment nous pouvons
    vous joindre.
  </p>

  <h2>Ce qui se passe après un signalement</h2>
  <p>
    Les signalements de trois comptes de plus de sept jours masquent la carte
    du Hub et son image de couverture jusqu’à ce qu’un modérateur l’examine ;
    le propriétaire reçoit un e-mail à ce moment-là, et le modérateur aussi.
    Un dossier que d’autres ont copié demande davantage de signalements, et
    les signalements d’un compte peuvent masquer au plus trois cartes par
    semaine. Le lien public continue de fonctionner jusqu’à ce qu’un
    modérateur rende le dossier privé, ce que nous faisons lorsque le contenu
    est illicite. Les propriétaires peuvent faire appel à la même adresse.
  </p>

  <h2>Droit d’auteur (DMCA)</h2>
  <p>
    Envoyez une notification qui identifie l’œuvre, l’URL de la publication
    prétendument contrefaisante, vos coordonnées, une déclaration selon
    laquelle vous croyez de bonne foi que l’utilisation n’est pas autorisée,
    et une déclaration, sous peine de parjure, que vous êtes le titulaire des
    droits ou autorisé à agir en son nom. Nous visons un examen des
    notifications sous deux jours ouvrés. Une contrefaçon répétée peut
    entraîner la résiliation du compte. Nous pouvons transmettre votre
    notification, coordonnées comprises, à la personne qui a publié le
    contenu.
  </p>

  <h2>Contre-notification</h2>
  <p>
    Si nous avons retiré ou masqué quelque chose qui vous appartient et que
    vous pensez qu’il s’agit d’une erreur ou d’une mauvaise identification,
    écrivez à la même adresse en joignant :
  </p>
  <ul>
    <li>votre signature, physique ou électronique ;</li>
    <li>
      ce qui a été retiré et où cela se trouvait (l’URL qu’il avait avant
      d’être retiré) ;
    </li>
    <li>
      une déclaration, sous peine de parjure, selon laquelle vous croyez de
      bonne foi que le retrait résulte d’une erreur ou d’une mauvaise
      identification ;
    </li>
    <li>vos nom, adresse et numéro de téléphone ;</li>
    <li>
      votre consentement à la compétence du tribunal fédéral du district de
      votre adresse — ou, si vous êtes hors des États-Unis, de tout district
      où nous pouvons être trouvés — et le fait que vous accepterez la
      signification des actes de procédure de la personne qui a envoyé la
      notification.
    </li>
  </ul>
  <p>
    Nous transmettons une contre-notification valable au plaignant. S’il ne
    saisit pas la justice, nous pouvons rétablir le contenu sous 10 à 14 jours
    ouvrés.
  </p>

  <h2>Aide pour le compte</h2>
  <ul>
    <li>
      <strong>Récupérer vos fichiers.</strong> Exporter, dans le menu Partage
      d’un dossier, écrit le dossier entier — local ou cloud — en un fichier
      <code>.pile</code> ; dans le navigateur, il va dans vos téléchargements.
      Le dossier publié par quelqu’un d’autre propose à la place Télécharger
      en <code>.pile</code>, et seulement tant que son auteur autorise les
      copies et les téléchargements <code>.pile</code>.
    </li>
    <li>
      <strong>Supprimer le compte.</strong> Cela se fait dans l’app, qui vous
      demande d’abord de vous reconnecter — une session périmée ne peut pas
      supprimer un compte.
    </li>
    <li>
      <strong>Une invitation restée sans suite.</strong> Une invitation en
      attente expire au bout de 14 jours ; le propriétaire peut simplement la
      renvoyer.
    </li>
    <li>
      <strong>Une limite atteinte.</strong> Free, c’est 100 Mo pour l’ensemble
      de vos dossiers cloud et de la corbeille, un fichier jusqu’à 25 Mo, et 3
      publications sur le Hub. Un lien public a aussi un budget mensuel
      d’usage raisonnable pour ce qu’il sert aux visiteurs. Détails sur
      <NuxtLink to="/pricing">Tarifs</NuxtLink>.
    </li>
  </ul>

  <h2>Signalements de sécurité</h2>
  <p>
    Vous avez trouvé un moyen de lire ou de modifier ce que vous ne devriez
    pas ? Écrivez à
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> avec les étapes
    pour le reproduire. Testez, s’il vous plaît, sur votre propre compte et
    avec vos propres données — pas sur les dossiers des autres — et laissez-nous
    une chance de corriger avant de publier.
  </p>
</template>
