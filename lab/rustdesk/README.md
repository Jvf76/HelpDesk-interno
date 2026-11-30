# Uai Suporte · experiência RustDesk

Esta branch parte do commit 4315f47 do painel. Ela testa o cadastro com token de uso único, a telemetria de CPU e memória e o consentimento local num PC Windows dedicado. O painel e o serviço usam um banco de LAB separado. O backend valida o usuário, a permissão de controle e a identidade do equipamento.

## Ensaio de consentimento

1. No painel LAB, gere a ativação em Computadores. Instale o receptor de teste em uma VM Windows livre. O instalador identifica e bloqueia a substituição de uma instalação regular do Uai.
2. Informe o token no receptor. A identidade é gravada pelo mecanismo protegido do Uai. Abra o ícone da bandeja para consultar o estado. Reinicie o Windows para conferir a persistência do cadastro.
3. Nos detalhes do equipamento, clique em **Solicitar aceite** no cartão **Teste de consentimento**. O pedido identifica o técnico e expira após um minuto. O botão **Aceitar** aparece no Windows. Fechar o diálogo registra a recusa.
4. Confira no painel a resposta. Confira também CPU e memória após a coleta periódica pelo serviço. Imagem, vídeo e controle remoto não fazem parte deste ensaio.

O endpoint do receptor deste LAB é `https://suporte.internal:19443`. O serviço do painel e o banco devem ser exclusivos do LAB. A verificação TLS do Windows continua ativa. O instalador que testa o aceite usa os componentes Uai de bandeja e telemetria; o fork nativo ainda é uma compilação separada.

## Fonte RustDesk

O submódulo upstream fixa a revisão `e78e6ab0eeff817f3d429bb238ca72c8975c8210`. Execute `bash lab/rustdesk/prepare.sh` em um checkout limpo desta branch para criar uma árvore de build em `dist/rustdesk-uai`, aplicar o patch Windows e usar o ícone Uai. O patch configura nome do produto, perfil receptor e consentimento por clique. A rede do motor permanece limitada ao loopback para esta etapa. A licença e os créditos do upstream permanecem na árvore. Para compilar o cliente completo, a árvore preparada exige as ferramentas de build Windows do RustDesk e do Flutter.

O cliente web do upstream depende de um runtime JavaScript que está fora do repositório público (ver AGENTS.md, seção Web Architecture). Integrar um transporte autenticado e autorizado por sessão, comprovar o encerramento local e testar o UAC em Windows real são etapas posteriores.
