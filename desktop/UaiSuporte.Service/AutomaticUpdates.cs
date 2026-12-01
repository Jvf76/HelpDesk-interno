using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using UaiSuporte.Agent;

namespace UaiSuporte.Service;

internal static class AutomaticUpdates
{
    private static readonly string Cache = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.ProgramFiles), "UaiTelecom", "UaiSuporte", "Updates");
    private static readonly Version Installed = Version.Parse(typeof(AutomaticUpdates).Assembly.GetName().Version!.ToString(3));
    private static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false }) {
        BaseAddress = new Uri("https://suporte.internal/lab/"), Timeout = TimeSpan.FromMinutes(30), MaxResponseContentBufferSize = 4096
    };
    private static readonly string Ready = Path.Combine(Cache, "ready.json");

    private static readonly object ChoiceLock = new();
    private static readonly string Choice = Path.Combine(Cache, "choice.txt");

    private static string Id(ReleaseOffer offer) => $"{offer.Version}-{offer.Hash}";
    private static string ReadChoice() => File.Exists(Choice) ? File.ReadAllText(Choice) : "";

    internal static object? Prompt()
    {
        lock (ChoiceLock) {
            if (!File.Exists(Ready)) return null;
            var offer = Verify(File.ReadAllBytes(Ready));
            var id = Id(offer);
            var choice = ReadChoice();
            if (offer.Version <= Installed || choice == "accept " + id || choice == "decline " + id) return null;
            return new { id, version = offer.Version.ToString(), notes = offer.Notes };
        }
    }

    internal static bool SaveChoice(string id, string decision)
    {
        lock (ChoiceLock) {
            if (decision is not ("accept" or "decline") || !File.Exists(Ready)) return false;
            var offer = Verify(File.ReadAllBytes(Ready));
            if (offer.Version <= Installed || Id(offer) != id) return false;
            File.WriteAllText(Choice + ".tmp", decision + " " + id);
            File.Move(Choice + ".tmp", Choice, true);
            return true;
        }
    }

    private static ReleaseOffer Verify(byte[] bytes)
    {
        using var key = ECDsa.Create();
        using var resource = typeof(AutomaticUpdates).Assembly.GetManifestResourceStream("windows-lab-public.pem")!;
        using var reader = new StreamReader(resource);
        key.ImportFromPem(reader.ReadToEnd());
        return ReleaseOffer.Verify(bytes, key);
    }

    private static string Package(ReleaseOffer offer) => Path.Combine(Cache, $"upgrade-{offer.Version}.exe");

    private static readonly object DownloadLock = new();
    private static Task download = Task.CompletedTask;
    private static volatile string downloadState = "idle";
    internal static string DownloadState => downloadState;

    internal static Task RequestDownload(CancellationToken stop)
    {
        lock (DownloadLock) {
            if (download.IsCompleted) {
                downloadState = "checking";
                download = Download(stop);
            }
            return download;
        }
    }

    private static async Task Download(CancellationToken stop)
    {
        try {
            downloadState = await Stage(stop) ? "ready" : "current";
        } catch (Exception) when (!stop.IsCancellationRequested) {
            downloadState = "failed";
            ServiceRuntime.Log("UPDATE_CHECK_FAILED");
        }
    }

    internal static async Task StageLoop(CancellationToken stop)
    {
        while (!stop.IsCancellationRequested) {
            await RequestDownload(stop);
            await Task.Delay(TimeSpan.FromHours(6), stop);
        }
    }

    private static async Task<bool> Stage(CancellationToken stop)
    {
        var metadata = await Client.GetByteArrayAsync("update-choice-win-x64.json", stop);
        var offer = Verify(metadata);
        if (offer.Version <= Installed) return false;
        DeviceStore.SecureDirectory(Cache);
        string package = Package(offer);
        if (File.Exists(Ready) && File.Exists(package) &&
            (await File.ReadAllBytesAsync(Ready,stop)).SequenceEqual(metadata)) return true;

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stop);
        deadline.CancelAfter(TimeSpan.FromMinutes(30));
        var ct = deadline.Token;
        using var response = await Client.GetAsync($"update-{offer.Version}-win-x64.exe", HttpCompletionOption.ResponseHeadersRead, ct);
        response.EnsureSuccessStatusCode();
        if (response.Content.Headers.ContentLength is long length && length != offer.Size)
            throw new InvalidDataException();
        string partial = Path.Combine(Cache, "download.partial");
        try {
            await using var input = await response.Content.ReadAsStreamAsync(ct);
            await using (var output = new FileStream(partial, FileMode.Create, FileAccess.ReadWrite, FileShare.None)) {
                byte[] buffer = new byte[128 * 1024];
                int count;
                while ((count = await input.ReadAsync(buffer, ct)) > 0) {
                    if (output.Position + count > offer.Size) throw new InvalidDataException();
                    await output.WriteAsync(buffer.AsMemory(0,count),ct);
                }
                output.Position = 0;
                if (!offer.Matches(output)) throw new InvalidDataException();
                output.Flush(true);
            }
            File.Move(partial, package, true);
            await File.WriteAllBytesAsync(Ready + ".tmp", metadata, ct);
            File.Move(Ready + ".tmp", Ready, true);
            ServiceRuntime.Log("UPDATE_READY_FOR_STARTUP");
            return true;
        } finally { File.Delete(partial); }
    }

    // Called before any pipe, remote engine, or presenter lease can open on this service instance.
    internal static async Task ApplyAtStartup(CancellationToken stop)
    {
        if (!File.Exists(Ready)) return;
        DeviceStore.SecureDirectory(Cache);
        var offer = Verify(await File.ReadAllBytesAsync(Ready,stop));
        if (offer.Version <= Installed) { File.Delete(Ready); return; }
        if (ReadChoice() != "accept " + Id(offer)) return;
        var package = Package(offer);
        // Consume once: a failed or rolled back upgrade must not loop on service restart.
        File.Delete(Ready);
        using var file = new FileStream(package, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (!offer.Matches(file)) throw new InvalidDataException();
        stop.ThrowIfCancellationRequested();
        var info = new ProcessStartInfo(package) { UseShellExecute = false, WorkingDirectory = Cache };
        info.ArgumentList.Add("--apply-update");
        using var process = Process.Start(info) ?? throw new IOException();
        await process.WaitForExitAsync(stop);
        if (process.ExitCode != 0) throw new IOException("Atualização pendente de nova tentativa.");
    }

    internal static void CleanInstalledPackages()
    {
        if (!Directory.Exists(Cache)) return;
        foreach (var file in Directory.EnumerateFiles(Cache, "upgrade-*.exe")) {
            var name = Path.GetFileNameWithoutExtension(file);
            if (Version.TryParse(name.Substring("upgrade-".Length), out var version) && version <= Installed) {
                try { File.Delete(file); } catch (IOException) { /* Setup may still be exiting. */ }
            }
        }
    }
}
