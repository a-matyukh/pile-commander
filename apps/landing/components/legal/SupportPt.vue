<!-- The body of /support in Brazilian Portuguese: the same page as SupportEn.vue -->
<script setup lang="ts">
const { abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    Um só endereço para tudo:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> — dúvidas sobre a
    conta, denúncias de abuso, notificações de direitos autorais e relatos de
    segurança. Somos uma equipe pequena, então uma resposta pode levar alguns
    dias úteis; notificações de direitos autorais e qualquer assunto que
    envolva um menor passam na frente.
  </p>

  <h2>Denunciar uma publicação</h2>
  <p>
    Com a conta conectada, use “Denunciar” no cartão do Hub ou na própria pasta
    publicada. O formulário aceita até 280 caracteres, você não pode denunciar
    uma publicação sua, e há um limite de 20 denúncias por dia por conta.
  </p>
  <p>
    Sem estar conectado, escreva para o endereço acima. Inclua a URL
    (<code>/username/slug</code>), o que há de errado e como podemos falar com
    você.
  </p>

  <h2>O que acontece depois de uma denúncia</h2>
  <p>
    Denúncias de três contas com mais de sete dias ocultam o cartão do Hub e a
    imagem de capa dele até que um moderador analise; o dono recebe um e-mail
    quando isso acontece, e o moderador também. Uma pasta que outras pessoas
    copiaram exige mais denúncias, e as denúncias de uma conta contam para
    ocultar no máximo três cartões por semana. O link público continua
    funcionando até que um moderador torne a pasta privada, o que fazemos
    quando o conteúdo é ilícito. Os donos podem recorrer no mesmo endereço.
  </p>

  <h2>Direitos autorais (DMCA)</h2>
  <p>
    Envie uma notificação que identifique a obra, a URL da publicação que
    supostamente infringe, os seus dados de contato, uma declaração de que você
    acredita de boa-fé que o uso não é autorizado e uma declaração, sob pena de
    perjúrio, de que você é o titular dos direitos ou está autorizado a agir
    em nome dele. Buscamos analisar as notificações em até dois dias úteis.
    Infrações repetidas podem levar ao encerramento da conta. Podemos repassar
    a sua notificação, com os seus dados de contato, a quem publicou o
    material.
  </p>

  <h2>Contranotificação</h2>
  <p>
    Se removemos ou ocultamos algo seu e você acredita que foi um engano ou uma
    identificação errada, escreva para o mesmo endereço com:
  </p>
  <ul>
    <li>a sua assinatura, física ou eletrônica;</li>
    <li>
      o que foi removido e onde estava (a URL que tinha antes de sair do ar);
    </li>
    <li>
      uma declaração, sob pena de perjúrio, de que você acredita de boa-fé que
      foi removido por engano ou identificação errada;
    </li>
    <li>o seu nome, endereço e telefone;</li>
    <li>
      o seu consentimento à jurisdição do tribunal federal do distrito do seu
      endereço — ou, se você estiver fora dos Estados Unidos, de qualquer
      distrito em que possamos ser encontrados — e de que você aceitará a
      citação de quem enviou a notificação.
    </li>
  </ul>
  <p>
    Encaminhamos uma contranotificação válida a quem reclamou. Se essa pessoa
    não for à Justiça, podemos restaurar o material em 10 a 14 dias úteis.
  </p>

  <h2>Ajuda com a conta</h2>
  <ul>
    <li>
      <strong>Tirar os seus arquivos.</strong> Exportar, no menu Compartilhar
      de uma pasta, grava a pasta inteira — local ou na nuvem — num
      <code>.pile</code>; no navegador, vai para os seus downloads. A pasta
      publicada por outra pessoa tem Baixar <code>.pile</code> no lugar, e
      só enquanto o autor permite cópias e downloads de <code>.pile</code>.
    </li>
    <li>
      <strong>Apagar a conta.</strong> Isso é feito no app, que antes pede para
      você entrar de novo — uma sessão antiga não pode apagar uma conta.
    </li>
    <li>
      <strong>Um convite que não deu em nada.</strong> Um convite pendente
      expira depois de 14 dias; o dono pode simplesmente enviar de novo.
    </li>
    <li>
      <strong>Bateu num limite.</strong> O Free tem 100 MB somando as suas
      pastas na nuvem e a lixeira, um arquivo de até 25 MB e 3 publicações no
      Hub. Um link público também tem uma cota mensal de uso justo para o que
      serve aos visitantes. Detalhes em
      <NuxtLink to="/pricing">Preços</NuxtLink>.
    </li>
  </ul>

  <h2>Relatos de segurança</h2>
  <p>
    Encontrou um jeito de ler ou alterar algo que não deveria? Escreva para
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a> com os passos para
    reproduzir. Teste, por favor, na sua própria conta e com os seus próprios
    dados — não nas pastas de outras pessoas — e nos dê a chance de corrigir
    antes de divulgar.
  </p>
</template>
