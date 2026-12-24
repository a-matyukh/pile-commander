<!-- The body of /terms in Spanish: the same terms as TermsEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, governingLaw, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Pile Commander es un gestor de archivos y un espacio creativo. La app en tu
    computadora funciona sin cuenta, y estos términos no rigen lo que haces
    allí. Lo que sigue cubre el servicio en la nube: las carpetas que guardas en
    la nube, las invitaciones, los enlaces públicos, la publicación opcional en
    el Hub y los planes de pago con más espacio. No es un servicio de
    alojamiento de archivos de uso general.
  </p>

  <h2>Quiénes somos</h2>
  <p>
    El servicio lo opera <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>,
    con sede en {{ operatorLocation }}. Las preguntas sobre estos términos van a
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Cuentas</h2>
  <p>
    Te registras con una dirección de correo y una contraseña, y confirmas la
    dirección antes de que la cuenta funcione. También la usamos para hacer
    llegar las invitaciones que envías y para contactarte sobre moderación.
    Debes tener al menos 13 años y la edad suficiente para aceptar el
    tratamiento de tus datos donde vives; en gran parte de la UE son 16.
  </p>
  <p>
    Eres responsable de lo que subes y de a quién invitas. No compartas tu
    contraseña. Puedes borrar la cuenta en la app; antes te pide volver a
    iniciar sesión. Podemos suspender una cuenta que abuse del servicio o de
    estos términos.
  </p>

  <h2>Tu contenido</h2>
  <p>
    Lo que subes sigue siendo tuyo. Para que el servicio funcione, nos permites
    guardarlo, servirlo a las personas con las que lo compartes, conservar las
    copias que nuestros proveedores tienen en sus respaldos y —solo para
    carpetas públicas— generar imágenes de vista previa para que los visitantes
    no tengan que descargar tus originales.
  </p>
  <p>
    Una carpeta pública está en vivo: cualquiera con el enlace la ve tal como
    está ahora, no una copia congelada. Mientras «Permitir copias y descargas
    .pile» esté activado, los visitantes pueden copiar esa carpeta a su propia
    cuenta o descargarla como <code>.pile</code>. Retirar una carpeta del Hub no
    la hace privada: eso es un interruptor aparte en la app.
  </p>

  <h2>Contenido prohibido</h2>
  <p>
    No puedes publicar, compartir ni mostrar en el Hub nada que sea ilegal donde
    operamos, incluido (entre otros): material de abuso sexual infantil;
    contenido que explote o ponga en peligro a menores; contenido terrorista;
    malware; imágenes íntimas sin consentimiento; doxxing; o material que
    infrinja los derechos de autor, las marcas u otros derechos de otra
    persona.
  </p>

  <h2>Abuso del servicio</h2>
  <p>
    Están prohibidos el spam, el phishing y usar el Hub como alojamiento de
    archivos gratuito para desconocidos. También lo está eludir los límites:
    descargar en masa carpetas públicas de otras personas, automatizar la app
    para esquivar cuotas, límites de frecuencia o el medidor de uso razonable de
    los enlaces públicos, o abrir cuentas adicionales con ese fin.
  </p>

  <h2>Límites y uso razonable</h2>
  <p>
    Free da a una cuenta 100 MB entre sus carpetas en la nube y la papelera; un
    archivo de hasta 25 MB; y 3 publicaciones en el Hub. Los planes de pago dan
    más espacio, archivos más grandes y el Hub sin límite; sus cifras están en
    la página de <NuxtLink to="/pricing">Precios</NuxtLink>. Lo que una carpeta
    pública sirve a personas con las que no está compartida se mide cada mes
    contra la asignación del dueño, y las solicitudes tienen un límite de
    frecuencia.
  </p>
  <p>
    Podemos cambiar estas cifras a medida que aprendemos cuáles deben ser. No
    bloquearemos ni borraremos en silencio lo que ya hayas subido.
  </p>

  <h2>Planes de pago y facturación</h2>
  <p>
    Los planes de pago son suscripciones a más espacio en la nube, pagadas por
    adelantado cada mes o cada año. Se diferencian en cuánto espacio dan, no en
    lo que puede hacer la app. Los planes y sus precios están en la página de
    <NuxtLink to="/pricing">Precios</NuxtLink>.
  </p>
  <p>
    Los pagos los gestiona Polar (Polar Software, Inc.), nuestro comerciante
    registrado (merchant of record). Polar te vende la suscripción, cobra en tu
    método de pago, agrega o incluye el impuesto sobre las ventas o el IVA de tu
    país y envía los recibos; a la compra se aplican sus términos de venta. Para
    vincular un pago a tu cuenta, pasamos a Polar la dirección de correo de tu
    cuenta y un identificador interno de cuenta.
  </p>
  <p>
    Una suscripción se renueva automáticamente al final de cada periodo hasta
    que se cancela. Pasar a un plan más grande tiene efecto de inmediato, y
    pagas la diferencia por el resto del periodo actual; pasar a uno más
    pequeño tiene efecto cuando empieza el siguiente periodo.
  </p>
  <p>
    Si falla el pago de una renovación, tu plan se mantiene mientras Polar lo
    reintenta, hasta unas tres semanas, y puedes actualizar el método de pago en
    el portal de facturación. Si el pago sigue sin completarse, la suscripción
    termina y la cuenta pasa a Free.
  </p>
  <p>
    Si cambia el precio de tu plan, te escribimos al menos 30 días antes de que
    el nuevo precio se aplique a tu suscripción, y puedes cancelarla antes.
  </p>

  <h2>Cancelación y reembolsos</h2>
  <p>
    Puedes cancelar en cualquier momento en el portal de facturación, al que
    enlaza la app. El plan se mantiene hasta el final del periodo que pagaste;
    después la cuenta pasa a Free.
  </p>
  <p>
    Si un plan de pago no es para ti, escríbenos dentro de los 14 días
    posteriores a tu primer pago y te lo reembolsamos completo. Los pagos
    posteriores y las renovaciones no se reembolsan, salvo cuando la ley lo
    exija. Borrar tu cuenta cancela su suscripción de inmediato; la parte no
    usada del periodo no se reembolsa, salvo el reembolso de 14 días del primer
    pago.
  </p>
  <p>
    Cuando una cuenta pasa a un plan más pequeño o a Free y guarda más de lo
    que permite el nuevo límite, nada se borra de inmediato. Puedes abrir,
    descargar, mover y borrar tus archivos; no puedes agregar nuevos hasta que
    estés por debajo del límite. Si 90 días después del cambio la cuenta sigue
    por encima de su límite, podemos borrar sus carpetas en la nube, empezando
    por las que llevan más tiempo sin cambios, hasta que quepa. Te escribimos
    30 y 7 días antes.
  </p>

  <template v-if="ai_credits">
    <h2>Pile Commander AI y créditos</h2>
    <p>
      Pile Commander AI ejecuta las acciones de IA de la app —resumir una carpeta, sugerir nombres, ordenar en carpetas, ideas— con un modelo que elegimos, a través de nuestro servidor. Se paga con créditos. Usar tu propio proveedor o tu propio agente en su lugar no cuesta nada aquí.
    </p>
    <p>
      Los planes de pago incluyen una cantidad de créditos para cada mes natural (UTC); las cantidades están en la página de <NuxtLink to="/pricing">Precios</NuxtLink>. Se renueva el día 1 y lo que sobra no pasa al mes siguiente. Los paquetes de créditos se compran aparte, una vez, a través de Polar; el paquete inicial se vende una vez por cuenta, antes de cualquier otra compra de créditos; los créditos comprados no caducan mientras exista la cuenta. Una acción usa primero los créditos del plan y después los comprados.
    </p>
    <p>
      Cuántos créditos usa una acción depende de cuánto envía y recibe; la app muestra el saldo y cada cargo. Los créditos no tienen valor en dinero, no se pueden transferir y se pierden al eliminar la cuenta.
    </p>
    <p>
      Los paquetes de créditos no se reembolsan, salvo cuando la ley lo exija. Si el pago de un paquete se reembolsa o se revierte, sus créditos se retiran.
    </p>
    <p>
      Las sugerencias de la IA pueden ser erróneas, y nada cambia en tus carpetas hasta que lo confirmes. Podemos limitar el uso automatizado o excesivo y cambiar el modelo de Pile Commander AI.
    </p>
  </template>

  <h2>Denuncias, ocultación y retiro</h2>
  <p>
    No moderamos de antemano. Los visitantes con sesión iniciada pueden
    denunciar una publicación desde la app; las denuncias anónimas y los avisos
    de derechos de autor van a la dirección de la página de
    <NuxtLink to="/support">Soporte</NuxtLink>.
  </p>
  <p>
    Las denuncias de tres cuentas con más de siete días ocultan una tarjeta del
    Hub hasta que un moderador la revisa, y se avisa por correo al dueño. Una
    carpeta que otras personas han copiado necesita más denuncias, y las
    denuncias de una cuenta pueden ocultar como máximo tres tarjetas por semana.
    Ocultar una tarjeta no retira por sí solo el enlace público: hacemos
    privada una carpeta cuando su contenido es ilegal o un moderador decide que
    debe retirarse. Puedes apelar escribiendo a esa misma dirección.
  </p>

  <h2>Suspensión y cierre</h2>
  <p>
    Podemos ocultar una publicación, hacer privada una carpeta o suspender una
    cuenta que incumpla estos términos. La infracción reiterada de derechos de
    autor cierra la cuenta. Puedes dejarlo cuando quieras: borra una carpeta en
    la nube, o la cuenta entera, en la app.
  </p>

  <h2>Disponibilidad y cambios</h2>
  <p>
    El servicio en la nube no promete disponibilidad y no es un servicio de
    respaldo: guarda tu propia copia de todo lo que no puedas perder. Por eso
    mismo la app en tu computadora funciona sin conexión. Las funciones y los
    límites pueden cambiar a medida que crece el servicio.
  </p>
  <p>
    Podemos cambiar estos términos. La fecha de arriba se actualiza y, para
    cualquier cambio importante, escribimos a la dirección de tu cuenta. Seguir
    usando el servicio después implica aceptarlos.
  </p>

  <h2>Sin garantías, y lo que te debemos</h2>
  <p>
    El servicio se ofrece tal cual, sin garantías de ningún tipo. En la medida
    en que la ley lo permita, no somos responsables de datos perdidos,
    ganancias perdidas ni daños indirectos, y nuestra responsabilidad total se
    limita a lo que nos pagaste por el servicio en los 12 meses anteriores a la
    reclamación. Nada de esto elimina los derechos del consumidor a los que no
    se puede renunciar donde vives.
  </p>

  <h2>Ley aplicable y contacto</h2>
  <p>
    Estos términos se rigen por las leyes {{ governingLaw }}. Preguntas:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Cómo tratamos tus
    datos está en otra página: <NuxtLink to="/privacy">Privacidad</NuxtLink>.
  </p>
</template>
