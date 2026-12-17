<!-- The body of /privacy in Spanish: the same policy as PrivacyEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    La app en tu computadora no necesita cuenta y no nos envía nada. Esta página
    trata del servicio en la nube: qué guardamos cuando te registras, dónde
    está y cómo deshacerte de ello.
  </p>

  <h2>Quién es responsable</h2>
  <p>
    <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>,
    con sede en {{ operatorLocation }}, decide qué se recopila aquí y por qué.
    Preguntas, solicitudes, reclamaciones:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Qué guardamos</h2>
  <ul>
    <li>
      <strong>Tu cuenta</strong>: dirección de correo, contraseña (cifrada con
      hash; la guarda el sistema de inicio de sesión, nosotros nunca la vemos),
      nombre de usuario y nombre visible si los defines.
    </li>
    <li>
      <strong>Lo que pones en carpetas en la nube</strong>: archivos, notas,
      trazos de lápiz, conectores, nombres y atributos de archivo.
    </li>
    <li>
      <strong>Compartir</strong>: las direcciones de correo que escribes en una
      invitación (una invitación pendiente caduca a los 14 días), y quién es
      miembro de qué, con su rol.
    </li>
    <li>
      <strong>Publicaciones en el Hub</strong>: slug, descripción, etiquetas, la
      imagen de portada que subes y cuántas veces otros copiaron la carpeta.
    </li>
    <li>
      <strong>Denuncias</strong>: quién denunció qué publicación y el texto que
      escribió. Las ven los moderadores, no otros visitantes.
    </li>
    <li>
      <strong>Cómo se usa el producto</strong>: cuándo una subida a la nube
      empieza, se atasca o termina, y cuándo llegas a un límite de
      almacenamiento o de tamaño de archivo: tamaños, número de archivos, tipos
      de archivo y lo que escribas en el campo de texto libre de esas
      pantallas. Así se deciden las cifras de 100 MB y 25 MB sin encuestas.
    </li>
    <li>
      <strong>Medición</strong>: por día, el número de bytes que tus carpetas
      públicas sirvieron a personas con las que no están compartidas, y los
      bytes que tu cuenta descarga de carpetas públicas de otras personas.
    </li>
    <li>
      <strong>Registros técnicos</strong>: registros del servidor y los
      contadores que aplican los límites de frecuencia, por dirección IP. La
      parte de uso razonable de un enlace público se cuenta por dirección IPv4
      o por /64 de IPv6.
    </li>
    <li>
      <strong>Facturación</strong>: si compras un plan de pago: el plan,
      mensual o anual, su estado (activo, pago fallido, cancelado), el final
      del periodo actual y el identificador de tu suscripción en Polar. También
      registramos los eventos de facturación que nos envía Polar: su tipo y
      hora, la suscripción, su estado y el producto. Los datos de la tarjeta van
      a Polar y Stripe; nosotros nunca los vemos.
    </li>
    <li>
      <strong>Comentarios</strong>: si envías una nota desde la app, guardamos
      el correo, la categoría (error, idea u otro), el mensaje y las capturas de
      pantalla que adjuntes (hasta cinco), para poder leerla y responderte.
    </li>
    <li v-if="ai_credits">
      <strong>Pile Commander AI</strong> — tu saldo de créditos y un historial de asignaciones, compras y cargos: para cada solicitud de IA, el modelo, el número de tokens y el coste. No guardamos lo que envió la solicitud ni la respuesta.
    </li>
  </ul>

  <h2>Dónde se guarda</h2>
  <p>
    La base de datos y el sistema de inicio de sesión funcionan en Supabase en
    Irlanda (<code>eu-west-1</code>). Los archivos de tus carpetas en la nube
    están en un bucket privado de Backblaze B2 en la Unión Europea
    (<code>eu-central-003</code>, Países Bajos) y se sirven solo mediante enlaces que firmamos
    para un lector a la vez. Las capturas adjuntas a una nota de comentarios se
    quedan en el mismo proyecto irlandés de Supabase que la nota, no en ese
    bucket.
  </p>

  <h2>Quién más los procesa</h2>
  <ul>
    <li>Supabase: base de datos, cuentas, actualizaciones en vivo y capturas de los comentarios (Irlanda).</li>
    <li>Backblaze B2: almacenamiento de archivos (Unión Europea).</li>
    <li>
      Cloudflare — el Worker en <code>files.pile-commander.net</code>, por el que se descargan tus archivos (y, hasta 95 MB, se suben): comprueba nuestro enlace firmado, lee el archivo del bucket privado y puede guardar una copia en la caché perimetral de Cloudflare hasta un año para que las aperturas repetidas sean más rápidas. Una copia en caché solo se entrega con un enlace válido. Cloudflare también ejecuta la comprobación anti-robots (Turnstile) al registrarte.
    </li>
    <li>Render: el servidor de la API.</li>
    <li>Vercel: alojamiento de la app y de este sitio, y estadísticas de visitas de este sitio.</li>
    <li>Plunk: correos de inicio de sesión, invitaciones y moderación.</li>
    <li>
      Polar: el comerciante registrado (merchant of record) de los planes de
      pago: pago, cobros, impuesto sobre las ventas e IVA, recibos y el portal
      de facturación. Cuando inicias un pago, le pasamos la dirección de correo
      de tu cuenta y un identificador interno de cuenta; lo que introduces al
      pagar va directamente a Polar. Polar procesa las tarjetas a través de
      Stripe, y su propia política de privacidad cubre esos datos.
    </li>
    <li>
      Have I Been Pwned: cuando se define una contraseña o se usa para iniciar
      sesión, el sistema de inicio de sesión envía allí los primeros cinco
      caracteres de su hash SHA-1 para rechazar contraseñas filtradas
      conocidas. La contraseña en sí no se envía.
    </li>
    <li v-if="ai_credits">
      Fireworks AI — ejecuta el modelo de Pile Commander AI (Estados Unidos). Cuando lo usas, lo que necesita una acción —nombres de archivos y carpetas, texto de notas e imágenes reducidas a 512 px— pasa por nuestro servidor a Fireworks para obtener la respuesta. Si en su lugar configuras tu propio proveedor de IA, la app le envía lo mismo directamente. Retención cero: ni nosotros ni Fireworks guardamos las solicitudes ni las respuestas; no se escriben en registros ni en disco. Para responder más rápido, Fireworks puede mantener en memoria una caché con hash del comienzo de una solicitud hasta 24 horas, solo para nuestra cuenta.
    </li>
  </ul>
  <p>
    Este sitio cuenta las visitas con Vercel Web Analytics: la página abierta,
    el sitio del que vienes, tu país, navegador, sistema operativo y tipo de
    dispositivo. No usa cookies y no te sigue a otros sitios; una visita se
    reconoce por un hash de la solicitud que Vercel descarta en un día. La app
    en sí no tiene analítica. No hay rastreadores publicitarios en este sitio
    ni en la app, y no vendemos nada a nadie.
  </p>

  <h2>Qué ven otras personas</h2>
  <p>
    Una carpeta privada en la nube la ven tú y las personas con las que la
    compartes. Un enlace público no listado lo ve cualquiera que tenga la URL,
    en vivo, mientras sigues escribiendo. Una publicación en el Hub se ve en la
    galería pública, con tu nombre de usuario y tu nombre visible. Las
    denuncias no se muestran a otros visitantes.
  </p>
  <p>
    Hay dos cosas fáciles de pasar por alto. Todas las personas que comparten
    una carpeta contigo pueden ver la dirección de correo de cada una de las
    demás, incluida la tuya. Y las imágenes de vista previa solo se generan
    para carpetas públicas: una privada nunca se renderiza en nuestros
    servidores.
  </p>

  <h2>Cookies y almacenamiento del navegador</h2>
  <p>
    La app guarda tu sesión en el navegador para que no tengas que iniciar
    sesión dos veces al día. Este sitio guarda una cookie para el ajuste de
    tema claro u oscuro. Sin cookies de terceros, sin píxeles de seguimiento.
  </p>

  <h2>Cuánto tiempo lo guardamos</h2>
  <ul>
    <li>
      Papelera: las filas se eliminan definitivamente 30 días después de que
      las borres; los archivos detrás de ellas se limpian del almacenamiento un
      día o dos después, que es también el margen para deshacer un borrado
      accidental.
    </li>
    <li>Invitaciones pendientes: 14 días, y después la fila desaparece.</li>
    <li>
      Por encima del límite de un plan: si una cuenta sigue por encima de su
      límite 90 días después de pasar a un plan más pequeño o a Free, sus
      carpetas en la nube pueden borrarse, empezando por las que llevan más
      tiempo sin cambios, hasta que quepa. Escribimos 30 y 7 días antes.
    </li>
    <li>
      Borrar una carpeta en la nube borra lo que contiene. Borrar tu cuenta (en
      la app, tras volver a iniciar sesión) elimina la cuenta y todo lo
      vinculado a ella, incluidos los registros de uso y los contadores de
      medición.
    </li>
    <li>
      Registros del servidor: un plazo operativo corto. Los respaldos de
      nuestros proveedores duran un poco más.
    </li>
    <li>
      Notas de comentarios: las capturas durante 90 días, la nota como máximo
      un año. Borrar tu cuenta también borra las notas enviadas desde su
      dirección de correo, y las borramos antes si nos lo pides.
    </li>
    <li>
      Facturación: los datos de tu plan y tu suscripción duran tanto como la
      cuenta. El registro de eventos de facturación no contiene datos de tarjeta
      ni de contacto y se conserva tras borrar la cuenta, para la contabilidad y
      los reembolsos. Polar conserva sus registros de pago el tiempo que exigen
      las leyes fiscales y contables.
    </li>
    <li v-if="ai_credits">
      Pile Commander AI: el saldo y el historial se guardan mientras exista la cuenta.
    </li>
  </ul>

  <h2>Tus opciones</h2>
  <p>
    Puedes leer y corregir tu perfil en la app, exportar una carpeta entera
    como <code>.pile</code>, borrar una carpeta en la nube y borrar la propia
    cuenta. Para todo lo que no puedas hacer desde la app —una copia de lo que
    guardamos, una corrección, una objeción o un borrado que quieras
    confirmado— escribe a
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Si estás en la UE o
    en el Reino Unido, también tienes derecho a presentar una reclamación ante
    tu autoridad de protección de datos.
  </p>

  <h2>Menores</h2>
  <p>
    El servicio no está pensado para menores de 13 años, y donde la ley local
    fija una edad mayor para aceptar el tratamiento de datos, se aplica esa
    edad. Si descubrimos que una cuenta pertenece a alguien más joven, la
    borramos.
  </p>

  <h2>Seguridad</h2>
  <p>
    El acceso se controla en la propia base de datos, fila por fila, no solo en
    la app. El bucket de archivos es privado: las descargas pasan por enlaces
    que caducan (15 minutos por defecto), y las contraseñas las gestiona el
    sistema de inicio de sesión; nosotros nunca las guardamos. Si encuentras un
    fallo, la página de <NuxtLink to="/support">Soporte</NuxtLink> dice a dónde
    escribir.
  </p>

  <h2>Cambios</h2>
  <p>
    Cuando esta página cambia, la fecha de arriba cambia con ella. Para
    cualquier cambio importante, escribimos a la dirección de tu cuenta.
  </p>
</template>
