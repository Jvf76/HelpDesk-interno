# Atualizações do receptor Windows LAB

A partir da versão 0.8.8, o serviço procura uma versão mais recente ao iniciar e a cada seis horas em `https://suporte.internal/lab/update-choice-win-x64.json`. O computador precisa alcançar esse endereço e confiar no certificado HTTPS do laboratório.

O serviço confere a assinatura ECDSA do manifesto com a chave pública incorporada, o canal, a versão, o tamanho e o SHA-256 do pacote. O download pode ocorrer durante o uso. O aplicativo da bandeja apresenta a versão e a descrição assinada, com as opções de autorizar ou ignorar essa versão. Somente após autorização, a instalação ocorre na próxima inicialização do serviço, antes de disponibilizar o receptor para atendimento. O atualizador não solicita reinicialização do Windows. O instalador utiliza o fluxo de atualização que preserva o cadastro. Falhas de consulta são registradas como `UPDATE_CHECK_FAILED`. Um download validado gera `UPDATE_READY_FOR_STARTUP`.

A versão 0.8.7 utiliza um canal anterior que instala pacotes preparados sem apresentar uma escolha. Para introduzir o aviso com segurança, distribua a 0.8.8 manualmente aos computadores dessa versão e mantenha o manifesto anterior apontando para 0.8.7.

## Publicar uma versão posterior

Atualize as versões do serviço, aplicativo e instalador juntas e gere os artefatos Windows. Use Python 3.11 ou posterior e OpenSSL na máquina de publicação. O exemplo abaixo recebe nos argumentos os caminhos para o motor integrado gerado pelo build, o instalador manual, o diretório publicado em HTTPS e a chave privada correspondente à chave pública do serviço.

```bash
python3 scripts/publish-windows-update.py "$versao" "$motor" "$instalador" "$diretorio_lab" "$chave_privada" --notes "$descricao"
```

O publicador preserva pacotes já publicados sob o mesmo número de versão e substitui o manifesto após disponibilizar os dois executáveis. Guarde a chave privada de publicação fora do repositório e da raiz HTTP, com cópia de segurança de acesso restrito.

## Teste em Windows real

Em um PC LAB já cadastrado, anote o código e atualize manualmente para 0.8.8. Confira a versão, o mesmo código e a presença no painel. Para homologar a atualização automática, publique uma versão posterior assinada, confira o aviso, autorize, reinicie o Windows e confira a nova versão, o cadastro, a bandeja e o consentimento em um novo atendimento.
