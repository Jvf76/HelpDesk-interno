# Executar como administrador no atendimento Uai

O receptor 0.8.6 LAB registra a primeira falha observada na verificação do indicador de cada sessão. O evento inclui horário UTC, UUID da tentativa, componente LOCAL_UI e um código. A política de encerramento segue ativa. O evento sozinho não identifica qual aplicativo provocou a troca de desktop.

## Prova em um computador Windows

Use um equipamento de laboratório com alguém presente e uma conta administrativa autorizada para a operação. Mantenha o UAC na política habitual do equipamento.

1. No PC de teste, antes de iniciar o acesso, abra o Visualizador de Eventos como administrador e responda ao Windows. Inicie o atendimento pelo painel, confirme localmente e tente selecionar **Logs do Windows → Aplicativo** na janela já elevada. Registre se ela responde ao mouse. Encerre a sessão pelo botão local.
2. Feche o Visualizador de Eventos. Inicie um novo atendimento e use **Executar como administrador** para abrir o mesmo aplicativo a partir do desktop remoto. A pessoa presente observa se surge o UAC e se a barra continua acessível. Anote quem conseguiu responder, se o painel permaneceu conectado e o UUID da tentativa. Se houver pedido de credenciais, o responsável pode cancelar nessa primeira prova.
3. No PowerShell do usuário que recebeu a conexão, consulte as ocorrências recentes:

```powershell
Get-ChildItem "$env:LOCALAPPDATA\UaiTelecom\UaiSuporte\Ui\*\app.log*" -File |
    Select-String -SimpleMatch 'UAI_LOCAL_TRANSITION' |
    ForEach-Object { $_.Line } |
    Select-Object -Last 10
```

Compare o UUID da ocorrência com a tentativa do painel. INPUT_DESKTOP_ACCESS_DENIED significa que o Windows recusou a consulta. INPUT_DESKTOP_CHANGED identifica uma área de entrada diferente da habitual. INPUT_DESKTOP_OPEN_FAILED ou INPUT_DESKTOP_QUERY_FAILED indica falha na consulta. DISPLAY_LAYOUT_CHANGED aponta mudança de monitores. INDICATOR_NOT_VISIBLE indica que uma das janelas da barra ou do contorno já não estava visível. Uma sessão pode terminar por outra via antes que o receptor registre uma ocorrência.

A homologação exige uma sessão consentida que continue operável após aprovação e recusa do UAC, com encerramento local verificável e interrupção dos canais autorizados. Compilar o receptor e testar o exportador de diagnóstico não comprova esses comportamentos.
