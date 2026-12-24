<!-- The body of /terms in Brazilian Portuguese: the same terms as TermsEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, governingLaw, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    O Pile Commander é um gerenciador de arquivos e um espaço criativo. O app
    no seu computador funciona sem conta, e estes termos não regem o que você
    faz nele. O que vem a seguir trata do serviço de nuvem: as pastas que você
    guarda na nuvem, os convites, os links públicos, a listagem opcional no
    Hub e os planos pagos com mais espaço. Não é um serviço de hospedagem de
    arquivos de uso geral.
  </p>

  <h2>Quem somos</h2>
  <p>
    O serviço é operado pela <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>,
    com sede em {{ operatorLocation }}. Dúvidas sobre estes termos vão para
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>Contas</h2>
  <p>
    Você se cadastra com um endereço de e-mail e uma senha, e confirma o
    endereço antes de a conta funcionar. Também o usamos para entregar os
    convites que você envia e para falar com você sobre moderação. Você precisa
    ter pelo menos 13 anos, e idade suficiente para consentir com o tratamento
    dos seus dados onde mora — em grande parte da UE, são 16.
  </p>
  <p>
    Você é responsável pelo que envia e por quem convida. Não compartilhe a sua
    senha. Você pode apagar a conta no app; ele pede antes que você entre de
    novo. Podemos suspender uma conta que abuse do serviço ou destes termos.
  </p>

  <h2>O seu conteúdo</h2>
  <p>
    O que você envia continua sendo seu. Para operar o serviço, você nos permite
    armazená-lo, entregá-lo às pessoas com quem você o compartilha, manter as
    cópias que os nossos provedores têm em backups e — só para pastas públicas
    — gerar imagens de prévia para que os visitantes não precisem baixar os
    seus originais.
  </p>
  <p>
    Uma pasta pública é ao vivo: quem tiver o link a vê como está agora, não
    como uma cópia congelada. Enquanto “Permitir cópias e downloads de .pile”
    estiver ativado, os visitantes podem copiar essa pasta para a própria conta
    ou baixá-la como <code>.pile</code>. Tirar uma pasta do Hub não a torna
    privada — isso é outra chave, no app.
  </p>

  <h2>Conteúdo proibido</h2>
  <p>
    Você não pode publicar, compartilhar nem listar no Hub nada que seja ilegal
    onde operamos, incluindo (mas não só): material de abuso sexual infantil;
    conteúdo que explore ou ponha menores em perigo; conteúdo terrorista;
    malware; imagens íntimas sem consentimento; divulgação de dados pessoais
    para prejudicar (doxxing); ou material que viole direitos autorais, marca
    ou outros direitos de terceiros.
  </p>

  <h2>Abuso do serviço</h2>
  <p>
    Spam, phishing e usar o Hub como hospedagem gratuita de arquivos para
    estranhos são proibidos. Também é contornar os limites: baixar em massa as
    pastas públicas de outras pessoas, automatizar o app para fugir de cotas,
    limites de requisições ou do medidor de uso justo dos links públicos, ou
    abrir contas extras com o mesmo fim.
  </p>

  <h2>Limites e uso justo</h2>
  <p>
    O Free dá a uma conta 100 MB somando as suas pastas na nuvem e a lixeira;
    um único arquivo de até 25 MB; e 3 publicações no Hub. Os planos pagos dão
    mais espaço, arquivos maiores e o Hub sem limite; os números estão na página
    <NuxtLink to="/pricing">Preços</NuxtLink>. Servir uma pasta pública a
    pessoas com quem ela não é compartilhada é medido por mês em relação à
    cota do dono, e as requisições têm limite de frequência.
  </p>
  <p>
    Podemos mudar esses números à medida que aprendemos quais devem ser. Não
    vamos bloquear nem apagar em silêncio o que você já enviou.
  </p>

  <h2>Planos pagos e cobrança</h2>
  <p>
    Os planos pagos são assinaturas de mais espaço na nuvem, pagas mensal ou
    anualmente, adiantadas. Eles diferem no espaço que dão, não no que o app
    consegue fazer. Os planos e os preços estão na página
    <NuxtLink to="/pricing">Preços</NuxtLink>.
  </p>
  <p>
    Os pagamentos são tratados pela Polar (Polar Software, Inc.), nossa
    merchant of record. A Polar vende a assinatura a você, cobra o seu meio de
    pagamento, adiciona ou inclui o imposto sobre vendas ou o IVA do seu país e
    envia os recibos; os termos de venda dela valem para a compra. Para
    associar um pagamento à sua conta, passamos à Polar o e-mail da sua conta e
    um ID de conta interno.
  </p>
  <p>
    Uma assinatura renova automaticamente no fim de cada período até ser
    cancelada. Passar para um plano maior vale na hora, e você paga a diferença
    pelo resto do período atual; passar para um menor vale quando o próximo
    período começa.
  </p>
  <p>
    Se o pagamento de uma renovação falhar, o seu plano continua enquanto a
    Polar tenta de novo, por até cerca de três semanas, e você pode atualizar o
    meio de pagamento no portal de cobrança. Se o pagamento ainda assim não
    passar, a assinatura termina e a conta vai para o Free.
  </p>
  <p>
    Se o preço do seu plano mudar, escrevemos a você pelo menos 30 dias antes
    de o novo preço valer para a sua assinatura, e você pode cancelar antes.
  </p>

  <h2>Cancelamento e reembolsos</h2>
  <p>
    Você pode cancelar a qualquer momento no portal de cobrança, para onde o app
    leva. O plano continua até o fim do período pago; depois a conta vai para o
    Free.
  </p>
  <p>
    Se um plano pago não é para você, escreva em até 14 dias do primeiro
    pagamento e devolvemos tudo. Pagamentos posteriores e renovações não são
    reembolsados, salvo quando a lei exigir. Apagar a sua conta cancela na hora
    a assinatura; a parte não usada do período não é reembolsada, além do
    reembolso de 14 dias de um primeiro pagamento.
  </p>
  <p>
    Quando uma conta passa para um plano menor ou para o Free e guarda mais do
    que o novo limite, nada é apagado na hora. Você pode abrir, baixar, mover e
    apagar os seus arquivos; não pode adicionar novos até ficar abaixo do
    limite. Se, 90 dias depois da mudança, a conta ainda estiver acima do
    limite, podemos apagar as pastas dela na nuvem, começando pelas alteradas
    há mais tempo, até caber. Escrevemos a você 30 dias e 7 dias antes.
  </p>

  <template v-if="ai_credits">
    <h2>Pile Commander AI e créditos</h2>
    <p>
      O Pile Commander AI executa as ações de IA do app — resumir uma pasta, sugerir nomes, organizar em pastas, ideias — num modelo que escolhemos, pelo nosso servidor. É pago em créditos. Usar o seu próprio provedor ou o seu próprio agente em vez dele não custa nada aqui.
    </p>
    <p>
      Os planos pagos incluem uma cota de créditos para cada mês-calendário (UTC); os valores estão na página <NuxtLink to="/pricing">Preços</NuxtLink>. A cota se renova no dia 1º, e o que sobra dela não acumula. Os pacotes de créditos são comprados à parte, uma vez, pela Polar; o pacote inicial é vendido uma vez por conta, antes de qualquer outra compra de créditos; os créditos comprados não expiram enquanto a conta existir. Uma ação usa primeiro a cota do plano, depois os créditos comprados.
    </p>
    <p>
      Quantos créditos uma ação usa depende do quanto ela envia e recebe; o app mostra o saldo e cada cobrança. Créditos não têm valor em dinheiro, não podem ser transferidos e se perdem quando a conta é apagada.
    </p>
    <p>
      Pacotes de créditos não são reembolsados, salvo quando a lei exigir. Se o pagamento de um pacote for reembolsado ou estornado, os créditos dele são retirados.
    </p>
    <p>
      As sugestões da IA podem estar erradas, e nada nas suas pastas muda até você confirmar. Podemos limitar o uso automatizado ou excessivo, e trocar o modelo por trás do Pile Commander AI.
    </p>
  </template>

  <h2>Denúncias, ocultação e remoção</h2>
  <p>
    Não moderamos previamente. Visitantes conectados podem denunciar uma
    publicação pelo app; denúncias anônimas e notificações de direitos autorais
    vão para o endereço da página <NuxtLink to="/support">Suporte</NuxtLink>.
  </p>
  <p>
    Denúncias de três contas com mais de sete dias ocultam um cartão do Hub
    até que um moderador analise, e o dono recebe um e-mail. Uma pasta que
    outras pessoas copiaram exige mais denúncias, e as denúncias de uma conta
    contam para ocultar no máximo três cartões por semana. Ocultar um cartão
    não derruba, por si só, o link público: tornamos uma pasta privada quando o
    conteúdo é ilícito ou um moderador decide que ela precisa sair. Você pode
    recorrer escrevendo para esse mesmo endereço.
  </p>

  <h2>Suspensão e encerramento</h2>
  <p>
    Podemos ocultar uma publicação, tornar uma pasta privada ou suspender uma
    conta que descumpra estes termos. Infrações repetidas de direitos autorais
    encerram a conta. Você pode parar quando quiser: apague uma pasta na
    nuvem, ou a conta inteira, no app.
  </p>

  <h2>Disponibilidade e mudanças</h2>
  <p>
    O serviço de nuvem não traz promessa de disponibilidade e não é um serviço
    de backup — guarde a sua própria cópia de tudo o que você não pode perder.
    O app no seu computador funciona offline justamente por isso. Recursos e
    limites podem mudar conforme o serviço cresce.
  </p>
  <p>
    Podemos alterar estes termos. A data no topo muda, e para qualquer mudança
    relevante escrevemos ao endereço da sua conta. Continuar usando o serviço
    depois disso significa aceitar.
  </p>

  <h2>Sem garantia, e o que devemos a você</h2>
  <p>
    O serviço é fornecido como está, sem garantias de qualquer tipo. Na medida
    em que a lei permitir, não respondemos por dados perdidos, lucros cessantes
    ou danos indiretos, e a nossa responsabilidade total se limita ao que você
    nos pagou pelo serviço nos 12 meses anteriores à reclamação. Nada aqui
    retira direitos do consumidor a que não se pode renunciar onde você mora.
  </p>

  <h2>Lei aplicável e contato</h2>
  <p>
    Estes termos são regidos pela lei {{ governingLaw }}. Dúvidas:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Como tratamos os
    seus dados está numa página à parte:
    <NuxtLink to="/privacy">Privacidade</NuxtLink>.
  </p>
</template>
