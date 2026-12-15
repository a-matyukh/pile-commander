<!-- The body of /support in Spanish: the same page as SupportEn.vue -->
<script setup lang="ts">
const { abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Una sola dirección para todo:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> — preguntas sobre la
    cuenta, denuncias de abuso, avisos de derechos de autor e informes de
    seguridad. Somos un equipo pequeño, así que una respuesta puede tardar unos
    días hábiles; los avisos de derechos de autor y todo lo que tenga que ver
    con menores pasan primero.
  </p>

  <h2>Denunciar una publicación</h2>
  <p>
    Con tu sesión iniciada, usa Denunciar en la tarjeta del Hub o en la propia
    carpeta publicada. El formulario admite hasta 280 caracteres, no puedes
    denunciar tu propia publicación y hay un límite de 20 denuncias al día por
    cuenta.
  </p>
  <p>
    Sin sesión, escribe a la dirección de arriba. Incluye la URL
    (<code>/username/slug</code>), qué tiene de malo y cómo podemos
    contactarte.
  </p>

  <h2>Qué pasa después de una denuncia</h2>
  <p>
    Las denuncias de tres cuentas con más de siete días ocultan la tarjeta del
    Hub y su imagen de portada hasta que un moderador la revisa; se avisa por
    correo al dueño y al moderador. Una carpeta que otras personas han copiado
    necesita más denuncias, y las denuncias de una cuenta pueden ocultar como
    máximo tres tarjetas por semana. El enlace público sigue funcionando hasta
    que un moderador hace privada la carpeta, que es lo que hacemos cuando el
    contenido es ilegal. Los dueños pueden apelar en la misma dirección.
  </p>

  <h2>Derechos de autor (DMCA)</h2>
  <p>
    Envía un aviso que identifique la obra, la URL de la publicación
    presuntamente infractora, tus datos de contacto, una declaración de que
    crees de buena fe que el uso no está autorizado y una declaración, bajo pena
    de perjurio, de que eres el titular o estás autorizado para actuar en su
    nombre. Intentamos revisar los avisos en dos días hábiles. La infracción
    reiterada puede llevar al cierre de la cuenta. Podemos pasar tu aviso,
    incluidos tus datos de contacto, a la persona que publicó el material.
  </p>

  <h2>Contraaviso</h2>
  <p>
    Si retiramos u ocultamos algo tuyo y crees que fue un error o una
    identificación equivocada, escribe a la misma dirección con:
  </p>
  <ul>
    <li>tu firma, física o electrónica;</li>
    <li>qué se retiró y dónde estaba (la URL que tenía antes de retirarse);</li>
    <li>
      una declaración, bajo pena de perjurio, de que crees de buena fe que se
      retiró por error o por una identificación equivocada;
    </li>
    <li>tu nombre, dirección y número de teléfono;</li>
    <li>
      tu consentimiento a la jurisdicción del tribunal federal del distrito de
      tu dirección —o, si estás fuera de Estados Unidos, de cualquier distrito
      en el que podamos encontrarnos— y a recibir notificaciones judiciales de
      la persona que envió el aviso.
    </li>
  </ul>
  <p>
    Reenviamos un contraaviso válido a quien presentó la queja. Si no acude a
    los tribunales, podemos restaurar el material en un plazo de 10 a 14 días
    hábiles.
  </p>

  <h2>Ayuda con la cuenta</h2>
  <ul>
    <li>
      <strong>Sacar tus archivos.</strong> Exportar, en el menú Compartir de una
      carpeta, guarda la carpeta entera —local o en la nube— como un
      <code>.pile</code>; en el navegador va a tus descargas. Una carpeta
      publicada por otra persona tiene en su lugar Descargar
      <code>.pile</code>, y solo mientras su autor permita copias y descargas
      <code>.pile</code>.
    </li>
    <li>
      <strong>Borrar la cuenta.</strong> Está en la app y antes te pide volver
      a iniciar sesión: una sesión antigua no puede borrar una cuenta.
    </li>
    <li>
      <strong>Una invitación que no llegó.</strong> Una invitación pendiente
      caduca a los 14 días; el dueño puede simplemente enviarla de nuevo.
    </li>
    <li>
      <strong>Llegar a un límite.</strong> Free son 100 MB entre tus carpetas en
      la nube y la papelera, un archivo de hasta 25 MB y 3 publicaciones en el
      Hub. Un enlace público también tiene un presupuesto mensual de uso
      razonable para lo que sirve a los visitantes. Más detalles en
      <NuxtLink to="/pricing">Precios</NuxtLink>.
    </li>
  </ul>

  <h2>Informes de seguridad</h2>
  <p>
    ¿Encontraste una forma de leer o cambiar algo que no deberías? Escribe a
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> con los pasos para
    reproducirlo. Por favor, prueba con tu propia cuenta y tus propios datos
    —no con las carpetas de otras personas— y danos la oportunidad de
    corregirlo antes de publicarlo.
  </p>
</template>
