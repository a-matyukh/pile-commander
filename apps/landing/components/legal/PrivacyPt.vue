<!-- The body of /privacy in Brazilian Portuguese: the same page as PrivacyEn.vue -->
<script setup lang="ts">
const ai_credits = AI_CREDITS_OPEN
const { operatorName, operatorLocation, abuseEmail } = useSiteLegal()
</script>

<template>
  <p>
    O app no seu computador não precisa de conta e não nos envia nada. Esta
    página trata do serviço de nuvem: o que guardamos depois que você se
    cadastra, onde fica e como se livrar disso.
  </p>

  <h2>Quem é o responsável</h2>
  <p>
    A <a href="https://www.kmcn-lab.com/" target="_blank" rel="noopener noreferrer">{{ operatorName }}</a>, com sede em {{ operatorLocation }}, decide o que é
    coletado aqui e por quê. Dúvidas, pedidos, reclamações:
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>.
  </p>

  <h2>O que guardamos</h2>
  <ul>
    <li>
      <strong>A sua conta</strong> — endereço de e-mail, senha (com hash; o
      sistema de login a guarda, nós nunca a vemos), nome de usuário e nome de
      exibição, se você os definir.
    </li>
    <li>
      <strong>O que você coloca nas pastas na nuvem</strong> — arquivos, notas,
      traços de caneta, conectores, nomes e atributos dos arquivos.
    </li>
    <li>
      <strong>O compartilhamento</strong> — os e-mails que você digita num
      convite (um convite pendente expira depois de 14 dias), e quem é membro
      de quê, com o seu papel.
    </li>
    <li>
      <strong>As publicações no Hub</strong> — slug, descrição, tags, a imagem
      de capa que você envia e quantas vezes a pasta foi copiada por outras
      pessoas.
    </li>
    <li>
      <strong>As denúncias</strong> — quem denunciou qual publicação e o texto
      que escreveu. Visíveis para os moderadores, não para os outros
      visitantes.
    </li>
    <li>
      <strong>Como o produto é usado</strong> — quando um envio para a nuvem
      começa, trava ou termina, e quando você bate num teto de armazenamento ou
      de tamanho de arquivo: tamanhos, quantidade de arquivos, tipos de arquivo
      e o que você digitar na caixa de texto livre dessas telas. É assim que os
      números de 100 MB e 25 MB são decididos sem uma pesquisa.
    </li>
    <li>
      <strong>A medição</strong> — por dia, o número de bytes servidos das suas
      pastas públicas a pessoas com quem elas não são compartilhadas, e os bytes
      que a sua conta baixa das pastas públicas de outras pessoas.
    </li>
    <li>
      <strong>Registros técnicos</strong> — logs do servidor e os contadores
      que aplicam os limites de requisições, indexados por endereço IP. A cota
      de uso justo de um link público é contada por endereço IPv4 ou por /64 em
      IPv6.
    </li>
    <li>
      <strong>A cobrança</strong> — se você compra um plano pago: o plano,
      mensal ou anual, o estado dele (ativo, pagamento falhou, cancelado), o
      fim do período atual e o identificador da sua assinatura na Polar.
      Também registramos os eventos de cobrança que a Polar nos envia: tipo e
      horário, a assinatura, o estado e o produto. Os dados do cartão vão para
      a Polar e a Stripe; nós nunca os vemos.
    </li>
    <li>
      <strong>Comentários</strong> — se você envia uma mensagem pelo app,
      guardamos o e-mail, a categoria (bug, ideia ou outra), a mensagem e as
      capturas de tela que você anexar (até cinco), para podermos ler e
      responder.
    </li>
    <li v-if="ai_credits">
      <strong>Pile Commander AI</strong> — o seu saldo de créditos e um registro de concessões, compras e cobranças: para cada requisição de IA, o modelo, o número de tokens e o custo. Não guardamos o que uma requisição enviou nem a resposta.
    </li>
  </ul>

  <h2>Onde fica guardado</h2>
  <p>
    O banco de dados e o sistema de login rodam no Supabase, na Irlanda
    (<code>eu-west-1</code>). Os arquivos das suas pastas na nuvem ficam num
    bucket privado do Backblaze B2 na União Europeia
    (<code>eu-central-003</code>, Países Baixos) e são entregues apenas por
    links que assinamos para um leitor de cada vez. As capturas de tela
    anexadas a uma mensagem de comentário ficam no mesmo projeto irlandês do
    Supabase da mensagem, não nesse bucket.
  </p>

  <h2>Quem mais trata isso</h2>
  <ul>
    <li>Supabase — banco de dados, contas, atualizações ao vivo e capturas de tela dos comentários (Irlanda).</li>
    <li>Backblaze B2 — armazenamento de arquivos (União Europeia).</li>
    <li>
      Cloudflare — o Worker em <code>files.pile-commander.net</code>, por onde os seus arquivos são baixados (e, até 95 MB, enviados): ele confere o nosso link assinado, lê o arquivo do bucket privado e pode guardar uma cópia no cache de borda da Cloudflare por até um ano para que as aberturas repetidas sejam mais rápidas. Uma cópia em cache só é entregue mediante um link válido. A Cloudflare também faz a verificação anti-robô (Turnstile) no cadastro.
    </li>
    <li>Render — o servidor da API.</li>
    <li>Vercel — hospedagem do app e deste site, e estatísticas de visitas deste site.</li>
    <li>Plunk — e-mails de login, de convite e de moderação.</li>
    <li>
      Polar — a merchant of record dos planos pagos: checkout, pagamentos,
      imposto sobre vendas e IVA, recibos e o portal de cobrança. Quando você
      inicia um checkout, passamos a ela o e-mail da sua conta e um ID de conta
      interno; o que você digita no checkout vai direto para a Polar. A Polar
      processa os cartões pela Stripe, e a política de privacidade dela cobre
      esses dados.
    </li>
    <li>
      Have I Been Pwned — quando uma senha é definida ou usada para entrar, o
      sistema de login envia para lá os cinco primeiros caracteres do hash
      SHA-1 dela para rejeitar senhas vazadas conhecidas. A senha em si não é
      enviada.
    </li>
    <li v-if="ai_credits">
      Fireworks AI — executa o modelo por trás do Pile Commander AI (Estados Unidos). Quando você o usa, o que uma ação precisa — nomes de arquivos e pastas, texto das notas e imagens reduzidas a 512 px — passa pelo nosso servidor até a Fireworks para produzir a resposta. Se você configurar o seu próprio provedor de IA, o app envia o mesmo diretamente a ele. Retenção zero: nem nós nem a Fireworks guardamos as requisições nem as respostas — elas não são gravadas em logs nem em disco. Para responder mais rápido, a Fireworks pode manter em memória, por até 24 horas, um cache com hash do início de uma requisição, usado só para a nossa conta.
    </li>
  </ul>
  <p>
    Este site conta visitas com o Vercel Web Analytics: a página aberta, o site
    de onde você veio, o seu país, navegador, sistema operacional e tipo de
    dispositivo. Ele não define cookies e não segue você para outros sites; uma
    visita é reconhecida por um hash da requisição que a Vercel descarta em um
    dia. O app em si não tem análise de uso. Não há rastreadores de publicidade
    neste site nem no app, e não vendemos nada a ninguém.
  </p>

  <h2>O que os outros veem</h2>
  <p>
    Uma pasta privada na nuvem é visível para você e para as pessoas com quem
    você a compartilha. Um link público não listado é visível para qualquer
    pessoa que tenha a URL, ao vivo, enquanto você continua escrevendo. Uma
    publicação no Hub é visível na galeria pública, com o seu nome de usuário e
    o seu nome de exibição. As denúncias não são mostradas a outros
    visitantes.
  </p>
  <p>
    Duas coisas passam fácil despercebidas. Todas as pessoas que compartilham
    uma pasta com você podem ver o e-mail de cada uma das outras, inclusive o
    seu. E as imagens de prévia só são geradas para pastas públicas — uma
    pasta privada nunca é processada nos nossos servidores.
  </p>

  <h2>Cookies e armazenamento do navegador</h2>
  <p>
    O app guarda a sua sessão de login no navegador para você não entrar duas
    vezes por dia. Este site guarda um único cookie, para a configuração
    claro/escuro. Sem cookies de terceiros, sem pixels de rastreamento.
  </p>

  <h2>Por quanto tempo guardamos</h2>
  <ul>
    <li>
      Lixeira: as linhas são removidas de vez 30 dias depois de você apagar; os
      arquivos por trás delas são limpos do armazenamento um ou dois dias
      depois, que é também a janela para desfazer uma exclusão acidental.
    </li>
    <li>Convites pendentes: 14 dias, depois a linha some.</li>
    <li>
      Acima do limite de um plano: se uma conta ainda estiver acima do limite
      90 dias depois de passar para um plano menor ou para o Free, as pastas
      dela na nuvem podem ser apagadas, começando pelas alteradas há mais
      tempo, até caber. Escrevemos 30 dias e 7 dias antes.
    </li>
    <li>
      Apagar uma pasta na nuvem apaga o que há dentro dela. Apagar a sua conta
      (no app, depois de um novo login) remove a conta e tudo o que está ligado
      a ela, inclusive os registros de uso e os contadores de medição.
    </li>
    <li>
      Logs do servidor: uma janela operacional curta. Os backups nos nossos
      provedores duram um pouco mais.
    </li>
    <li>
      Mensagens de comentário: as capturas de tela por 90 dias, a mensagem em
      si por no máximo um ano. Apagar a sua conta também apaga as mensagens
      enviadas do e-mail dela, e as apagamos antes se você pedir.
    </li>
    <li>
      Cobrança: o seu plano e os detalhes da assinatura duram enquanto a conta.
      O registro de eventos de cobrança não tem dados de cartão nem de contato
      e permanece depois que a conta é apagada, para contabilidade e
      reembolsos. A Polar guarda os registros de pagamento dela pelo tempo que
      a lei tributária e contábil exigir.
    </li>
    <li v-if="ai_credits">
      Pile Commander AI: o saldo e o registro duram enquanto a conta.
    </li>
  </ul>

  <h2>As suas escolhas</h2>
  <p>
    Você pode ler e corrigir o seu perfil no app, exportar uma pasta inteira
    como <code>.pile</code>, apagar uma pasta na nuvem e apagar a própria
    conta. Para tudo o que você não consegue fazer pelo app — uma cópia do que
    guardamos, uma correção, uma oposição ou uma exclusão que você quer ver
    confirmada — escreva para
    <a :href="`mailto:${abuseEmail}`">{{ abuseEmail }}</a>. Se você estiver na
    UE ou no Reino Unido, também tem o direito de reclamar à sua autoridade de
    proteção de dados.
  </p>

  <h2>Crianças</h2>
  <p>
    O serviço não é voltado a menores de 13 anos, e onde a lei local fixa uma
    idade maior para consentir com o tratamento de dados, vale essa idade. Se
    soubermos que uma conta pertence a alguém mais novo, nós a apagamos.
  </p>

  <h2>Segurança</h2>
  <p>
    O acesso é aplicado no próprio banco de dados, linha por linha, e não só no
    app. O bucket de arquivos é privado: os downloads passam por links que
    expiram (15 minutos por padrão), e as senhas são tratadas pelo sistema de
    login, nunca guardadas por nós. Se você achar uma falha, a página
    <NuxtLink to="/support">Suporte</NuxtLink> diz para onde escrever.
  </p>

  <h2>Mudanças</h2>
  <p>
    Quando esta página muda, a data no topo muda junto. Para qualquer mudança
    relevante, escrevemos ao endereço da sua conta.
  </p>
</template>
