using System.Reflection;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using UaiSuporte.Transport;
namespace UaiSuporte.App;
internal static class Program
{
    [STAThread] static void Main(string[] args) {
        ApplicationConfiguration.Initialize();
        if(args.Contains("--printer-lab")) {
            using var printerMutex=new Mutex(true,"Local\\UaiSuportePrinterLab-"+Environment.UserName,out bool printerFirst);
            if(!printerFirst){MessageBox.Show("O teste de impressoras já está aberto na bandeja.");return;}
            Application.Run(new PrinterLab());return;
        }
        try { UaiSuporte.Agent.Provisioning.RequireCommittedInstallation(); } catch { MessageBox.Show("Instalação incompleta. Conclua o assistente ou a reversão pelo desinstalador antes de abrir o Uai Suporte."); return; }
        using var mutex = new Mutex(true,"Local\\UaiSuporteUnified-"+Environment.UserName,out bool first);
        if (!first) { MessageBox.Show("O Uai Suporte já está em execução. Abra pelo ícone junto ao relógio do Windows."); return; }
        try{Application.Run(new SupportWindow(args.Contains("--background")));}
        catch{MessageBox.Show("Não foi possível abrir a interface. Preserve o cadastro e solicite revisão dos arquivos da instalação à TI.","Uai Suporte");}
    }
}
sealed class SupportWindow : Form
{
    readonly WebView2 view = new() { Dock = DockStyle.Fill };

    readonly UaiSuporte.Agent.ReceiverWindow receiver = new(){TopLevel=false,FormBorderStyle=FormBorderStyle.None,Dock=DockStyle.Fill};
    readonly ToolStripStatusLabel status = new("");
    readonly string profile = Path.Combine(UiData.Root,"WebView2");
    bool ready, closing, exitRequested, initializing;
    readonly NotifyIcon tray=new();
    Task registrationTask=Task.CompletedTask;
    CancellationTokenSource registrationCancel=new();
    readonly System.Windows.Forms.Timer receivingMonitor = new(){Interval=1000};
    readonly ToolStripStatusLabel receivingStatus = new("Recepção: verificando cadastro local");
    readonly ToolStripButton stopReceiving = new("ENCERRAR ACESSO A ESTE COMPUTADOR");
    readonly System.Windows.Forms.Timer updateTimer = new() { Interval = 30000 };
    bool checkingUpdate;
    Form? updatePrompt;
    readonly StatusStrip bar=new();

    void ShowMain(){if(closing)return;ShowInTaskbar=true;Show();WindowState=FormWindowState.Normal;Activate();if(!ready)_=Initialize();}
    void Background(){Hide();ShowInTaskbar=false;}
    static void Log(string code) {
        try {
            var directory=UiData.Root;
            Directory.CreateDirectory(directory);
            var file=Path.Combine(directory,"app.log");
            if(File.Exists(file) && new FileInfo(file).Length>1048576) File.Move(file,file+".1",true);
            File.AppendAllText(file,$"{DateTimeOffset.UtcNow:O} {code}{Environment.NewLine}");
        } catch { /* Diagnostics never alter TLS or prevent the application from closing. */ }
    }
    public SupportWindow(bool background) {
        Log("APP_START_RECEIVE_ONLY");
        Text="Uai Suporte • Uai Telecom"; Size=new(680,560); MinimumSize=new(450,400); BackColor=Color.FromArgb(16,17,20);
        ShowInTaskbar = !background;
        if (background) WindowState = FormWindowState.Minimized;
        Resize += (_, _) => {
            if (WindowState == FormWindowState.Minimized && receiver.Registered) Background();
        };
        view.DefaultBackgroundColor=BackColor;
        using var icon=Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico");
        Icon=new Icon(icon!);
        Controls.Add(receiver);receiver.Show();Controls.Add(view);view.BringToFront();
        tray.Icon=Icon;tray.Text="Uai Suporte • verificando conexão";tray.Visible=true;
        var menu=new ContextMenuStrip {BackColor=Color.FromArgb(32,34,40),ForeColor=Color.White};
        menu.Items.Add("Abrir Uai Suporte",null,(_,_)=>ShowMain());
        menu.Items.Add("Copiar Meu código",null,(_,_)=>{if(!string.IsNullOrWhiteSpace(receiver.DeviceCode))Clipboard.SetText(receiver.DeviceCode);});
        var trayState=menu.Items.Add("Conectando");trayState.Enabled=false;
        menu.Opening+=(_,_)=>trayState.Text=receiver.ConnectionState;
        menu.Items.Add("Impressoras • teste LAB",null,(_,_)=>System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Environment.ProcessPath!,"--printer-lab"){UseShellExecute=true}));
        var search = menu.Items.Add("Procurar atualização");
        search.Click += async (_,_) => await SearchForUpdate(search);
        menu.Items.Add("Ver versão",null,(_,_)=>MessageBox.Show(this,"Uai Suporte "+Assembly.GetExecutingAssembly().GetName().Version,"Uai Suporte"));
        menu.Items.Add("Sair da interface",null,(_,_)=>{if(receiver.SessionActive&&MessageBox.Show(this,"O atendimento será encerrado. O monitoramento continuará pelo serviço. Sair da interface?","Uai Suporte",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;exitRequested=true;Close();});
        tray.ContextMenuStrip=menu;tray.DoubleClick+=(_,_)=>ShowMain();
        receiver.IndicatorFailure+=(id,reason)=>Log("UAI_LOCAL_TRANSITION "+JsonSerializer.Serialize(new{session=id,component="LOCAL_UI",code=reason,at=DateTimeOffset.UtcNow}));
        receiver.AttentionRequested+=()=>{updatePrompt?.Close();ShowMain();};
        FormClosing+=async(_,e)=>{
          if(closing)return;
          if(e.CloseReason==CloseReason.UserClosing&&!exitRequested&&receiver.Registered){e.Cancel=true;Background();return;}
          closing=true;registrationCancel.Cancel();
          if(e.CloseReason is CloseReason.WindowsShutDown or CloseReason.TaskManagerClosing){await receiver.Shutdown();return;}
          e.Cancel=true;try{await registrationTask;}catch{}await receiver.Shutdown();Close();
        };
        bar.Items.Add(status); bar.Items.Add(receivingStatus); bar.Items.Add(stopReceiving);
        stopReceiving.Click+=async(_,_)=>await receiver.StopLocal();
        bar.BackColor=Color.FromArgb(32,34,40);bar.ForeColor=Color.White;
        receivingMonitor.Tick+=(_,_)=>{receivingStatus.Text=receiver.ConnectionState;bar.Visible=receiver.CanStopLocal||!string.IsNullOrEmpty(status.Text);stopReceiving.Visible=receiver.CanStopLocal;tray.Text=("Uai Suporte • "+receiver.ConnectionState)[..Math.Min(63,("Uai Suporte • "+receiver.ConnectionState).Length)];};
        updateTimer.Tick += async (_,_) => await CheckForUpdatePrompt();
        updateTimer.Start();
        receivingMonitor.Start();
        Controls.Add(bar);bar.BringToFront();
        Shown+=async (_,_)=>{if(background)Background();await receiver.Initialize();if(receiver.Registered&&background)Background();else{ShowMain();}};
        FormClosed+=(_,_)=>{closing=true;updatePrompt?.Close();updateTimer.Dispose();receivingMonitor.Dispose();tray.Visible=false;tray.Dispose();view.Dispose();};
    }
    async Task SearchForUpdate(ToolStripItem item)
    {
        const string title = "Atualizações do Uai Suporte";
        item.Enabled = false;
        item.Text = "Procurando atualização…";
        try {
            using var http = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false }) {
                Timeout = TimeSpan.FromSeconds(15), MaxResponseContentBufferSize = 4096 };
            var manifest = await http.GetByteArrayAsync("https://suporte.internal/lab/update-choice-win-x64.json", registrationCancel.Token);
            using var key = System.Security.Cryptography.ECDsa.Create();
            using var reader = new StreamReader(typeof(SupportWindow).Assembly.GetManifestResourceStream("windows-lab-public.pem")!);
            key.ImportFromPem(reader.ReadToEnd());
            var offer = UaiSuporte.Service.ReleaseOffer.Verify(manifest, key);
            var current = typeof(SupportWindow).Assembly.GetName().Version!;
            if (closing) return;
            if (offer.Version <= current) {
                MessageBox.Show($"O Uai Suporte {current.ToString(3)} está atualizado.", title);
                return;
            }
            var choice = MessageBox.Show($"Versão {offer.Version} disponível.\n\n{offer.Notes}\n\nDeseja baixar ou verificar o pacote agora?",
                title, MessageBoxButtons.YesNo, MessageBoxIcon.Information, MessageBoxDefaultButton.Button2);
            if (choice != DialogResult.Yes || closing) return;
            var started = await UaiSuporte.Agent.LocalChannel.Send(new("update-download"), registrationCancel.Token);
            if (started.Status != 202) throw new IOException();
            item.Text = "Verificando o pacote…";
            while (!closing) {
                await Task.Delay(2000, registrationCancel.Token);
                var progress = await UaiSuporte.Agent.LocalChannel.Send(new("update-progress"), registrationCancel.Token);
                if (progress.Status != 200) throw new IOException();
                using var document = JsonDocument.Parse(progress.Body);
                var state = document.RootElement.GetProperty("state").GetString();
                if (state == "checking") continue;
                if (state == "current") { MessageBox.Show("O aplicativo está atualizado.", title); return; }
                if (state != "ready") throw new IOException();
                tray.ShowBalloonTip(5000,title,"Pacote de atualização pronto. A escolha de instalação é feita no aviso do aplicativo.",ToolTipIcon.Info);
                await CheckForUpdatePrompt();
                return;
            }
        } catch (Exception) {
            if (!closing) MessageBox.Show("Não foi possível concluir a consulta ou o download. Confira a conexão com a rede da Uai e tente novamente.", title);
        } finally {
            if (!closing) { item.Text = "Procurar atualização"; item.Enabled = true; }
        }
    }

    async Task CheckForUpdatePrompt()
    {
        if (closing || checkingUpdate || updatePrompt != null || receiver.CanStopLocal) return;
        checkingUpdate = true;
        try {
            var response = await UaiSuporte.Agent.LocalChannel.Send(new("update-offer"));
            if (response.Status != 200 || closing || receiver.CanStopLocal) return;
            using var data = JsonDocument.Parse(response.Body);
            var offer = data.RootElement;
            string version = offer.GetProperty("version").GetString()!;
            string notes = offer.GetProperty("notes").GetString()!;
            string id = offer.GetProperty("id").GetString()!;
            var popup = new Form { Text = "Atualização do Uai Suporte", Icon = Icon,
                StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
                MaximizeBox = false, MinimizeBox = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink,
                BackColor = Color.FromArgb(25,28,33), ForeColor = Color.White, Font = new Font("Segoe UI", 10) };
            var layout = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.TopDown,
                WrapContents = false, Dock = DockStyle.Fill, Padding = new Padding(20) };
            layout.Controls.Add(new Label { Text = $"Uai Suporte {version} disponível", AutoSize = true, Font = new Font(popup.Font, FontStyle.Bold) });
            layout.Controls.Add(new Label { Text = notes, MaximumSize = new Size(450,0), AutoSize = true, Margin = new Padding(3,12,3,12) });
            layout.Controls.Add(new Label { Text = "Se você autorizar, a instalação ocorrerá na próxima inicialização do serviço.", MaximumSize = new Size(450,0), AutoSize = true });
            var buttons = new FlowLayoutPanel { AutoSize = true, Margin = new Padding(0,14,0,0) };
            var accept = new Button { Text = "Autorizar atualização", AutoSize = true, ForeColor = Color.Black, BackColor = Color.White };
            var decline = new Button { Text = "Ignorar esta versão", AutoSize = true, ForeColor = Color.Black, BackColor = Color.White };
            var feedback = new Label { AutoSize = true, MaximumSize = new Size(450,0) };
            async Task Decide(string decision) {
                buttons.Enabled = false;
                try {
                    var saved = await UaiSuporte.Agent.LocalChannel.Send(new("update-choice", Decision:decision, UpdateId:id));
                    if (popup.IsDisposed) return;
                    if (saved.Status == 200 || saved.Status == 409) { popup.Close(); return; }
                } catch { Log("UPDATE_CHOICE_NOT_SAVED"); }
                if (!popup.IsDisposed) { feedback.Text = "Não foi possível salvar. Tente novamente."; buttons.Enabled = true; }
            }
            accept.Click += async (_,_) => await Decide("accept");
            decline.Click += async (_,_) => await Decide("decline");
            buttons.Controls.Add(accept); buttons.Controls.Add(decline);
            layout.Controls.Add(buttons); layout.Controls.Add(feedback); popup.Controls.Add(layout);
            popup.FormClosed += (_,_) => updatePrompt = null;
            updatePrompt = popup;
            popup.Show();
        } catch { Log("UPDATE_PROMPT_UNAVAILABLE"); }
        finally { checkingUpdate = false; }
    }
    async Task Initialize() {
        if(initializing||ready)return;initializing=true;
        try {
            var env=await CoreWebView2Environment.CreateAsync(Path.Combine(AppContext.BaseDirectory,"Runtime"),profile);
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsBuiltInErrorPageEnabled=false;
            core.NewWindowRequested+=(_,e)=>e.Handled=true;
            core.DownloadStarting+=(_,e)=>e.Cancel=true;
            core.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
            core.ServerCertificateErrorDetected+=(_,e)=>e.Action=CoreWebView2ServerCertificateErrorAction.Cancel;
            core.NavigationStarting+=(_,e)=>{ if(!ApiSession.TrustedSource(e.Uri)) e.Cancel=true; };
            core.FrameNavigationStarting+=(_,e)=>e.Cancel=true;
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=Resource;
            core.WebMessageReceived+=Message;
            core.ProcessFailed+=(_,_)=>status.Text="Falha no componente WebView2. Feche e abra o aplicativo.";
            Log("LOCAL_UI_READY");
            ready=true;
            core.Navigate(ApiSession.LocalOrigin+"/index.html");
        } catch (WebView2RuntimeNotFoundException) {
            Log("WEBVIEW2_RUNTIME_MISSING");
            status.Text="WebView2 Runtime ausente.";
            MessageBox.Show(this,"Instale o Microsoft Edge WebView2 Runtime Evergreen x64 pelo canal oficial da Microsoft ou da TI. O .NET já está incluído no pacote.","Dependência necessária");
        } catch { Log("WEBVIEW2_START_FAILED"); status.Text="Não foi possível iniciar a interface local. Verifique permissões e o WebView2 Runtime."; }
    }
    void Resource(object? sender,CoreWebView2WebResourceRequestedEventArgs e) {
        var uri=new Uri(e.Request.Uri);
        Stream? content=null;
        if(uri.GetLeftPart(UriPartial.Authority)==ApiSession.LocalOrigin && e.Request.Method=="GET" && uri.Query.Length==0) {
            string file=Uri.UnescapeDataString(uri.AbsolutePath).TrimStart('/');
            if(!file.Contains("..") && !file.Contains('\\')) {
                var assembly=Assembly.GetExecutingAssembly();
                var resource=assembly.GetManifestResourceNames().FirstOrDefault(n=>n.Replace('\\','/')=="ui/"+file);
                if(resource!=null)content=assembly.GetManifestResourceStream(resource);
            }
        }
        string type=Path.GetExtension(uri.AbsolutePath) switch {".html"=>"text/html; charset=utf-8",".js"=>"text/javascript; charset=utf-8",".css"=>"text/css; charset=utf-8",".svg"=>"image/svg+xml",".png"=>"image/png",".woff2"=>"font/woff2",_=>"application/octet-stream"};
        const string csp="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'";
        e.Response=view.CoreWebView2.Environment.CreateWebResourceResponse(content??new MemoryStream(),content==null?403:200,content==null?"Forbidden":"OK",$"Content-Type: {type}\r\nContent-Security-Policy: {csp}\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\n");
    }
    async void Message(object? sender,CoreWebView2WebMessageReceivedEventArgs e) {
        if(!ready || closing || !ApiSession.TrustedSource(e.Source)) return;
        string? id=null;
        try {
            if(e.WebMessageAsJson.Length>140000) return;
            using var doc=JsonDocument.Parse(e.WebMessageAsJson);
            var r=doc.RootElement;
            id=r.GetProperty("id").GetString();
            if(!Guid.TryParse(id,out _)) return;
            string path=r.GetProperty("path").GetString()??"";
            string method=r.GetProperty("method").GetString()??"";
            ApiReply reply;
            if(path=="/desktop/device"&&method=="GET") reply=new(200,JsonSerializer.Serialize(new{code=receiver.DeviceCode,state=receiver.ConnectionState,name=Environment.MachineName,registered=receiver.Registered,error=receiver.ActivationError}));
            else if(path=="/desktop/activate"&&method=="POST") {
              if(!registrationTask.IsCompleted)reply=ApiSession.Error(409,"Ativação em andamento.");
              else {
                string token=r.GetProperty("body").GetProperty("token").GetString()??"";
                try {
                  var activation=UaiSuporte.Agent.LocalChannel.Send(new("activate",Token:token),registrationCancel.Token);
                  registrationTask=activation;var result=await activation;reply=new(result.Status,result.Body);
                  await receiver.Initialize();if(result.Status==200)Background();
                } catch(HttpRequestException ex) { reply=ApiSession.Error(ex.HttpRequestError==HttpRequestError.SecureConnectionError?495:503,ex.HttpRequestError==HttpRequestError.SecureConnectionError?"Certificado TLS recusado.":"Servidor indisponível. Tente novamente mantendo o mesmo token."); }
                catch(InvalidOperationException ex) {reply=ApiSession.Error(400,ex.Message);}
                catch {reply=ApiSession.Error(400,"Cadastro incompleto ou corrompido. Solicite recuperação administrativa.");}
                finally {token="";}
              }
            }
            else {
              string? body=r.TryGetProperty("body",out var b)&&b.ValueKind!=JsonValueKind.Null?b.GetRawText():null;
              string? action=method=="GET"?path switch {"/identity"=>"identity","/connections"=>"history",_=>null}:null;
              if(action==null)reply=ApiSession.Error(403,"Operação não permitida.");
              else {try{var response=await UaiSuporte.Agent.LocalChannel.Send(new(action));reply=new(response.Status,response.Body);}catch{reply=ApiSession.Error(503,"Serviço indisponível. Cadastro preservado.");}}
            }
            Log("API_STATUS_"+reply.Status);
            if(closing || !ApiSession.TrustedSource(view.CoreWebView2.Source)) return;
            view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new {id,status=reply.Status,body=reply.Body}));

        } catch { if(!closing) status.Text="Requisição inválida bloqueada. Nenhum conteúdo sensível foi registrado."; }
    }
}
