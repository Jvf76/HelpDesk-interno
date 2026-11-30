using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace UaiSuporte.Service;

internal sealed record ReleaseOffer(Version Version, long Size, string Hash, string Notes)
{
    internal static ReleaseOffer Verify(byte[] document, ECDsa verifier)
    {
        if (document.Length > 4096) throw new InvalidDataException("Manifesto muito grande.");
        using var json = JsonDocument.Parse(document);
        var message = json.RootElement.GetProperty("message").GetString() ?? "";
        var signature = json.RootElement.GetProperty("signature").GetBytesFromBase64();
        if (!verifier.VerifyData(Encoding.UTF8.GetBytes(message), signature, HashAlgorithmName.SHA256,
                DSASignatureFormat.Rfc3279DerSequence))
            throw new InvalidDataException("Assinatura de atualização inválida.");
        var lines = message.Split('\n', 2);
        string notes = lines.Length == 2 ? lines[1] : "Atualização do aplicativo Windows distribuída pela equipe de TI.";
        if (notes.Length is 0 or >600 || notes.Any(char.IsControl)) throw new InvalidDataException("Descrição inválida.");
        var parts = lines[0].Split(' ');
        if (parts.Length != 4 || parts[0] != "UaiSuporte-LAB-win-x64" ||
            !Version.TryParse(parts[1], out var version) || version.Build < 0 ||
            version.Revision != -1 || version.ToString() != parts[1] ||
            !long.TryParse(parts[2], NumberStyles.None, CultureInfo.InvariantCulture, out var size) ||
            size <= 0 || size > 1024L * 1024 * 1024 ||
            parts[3].Length != 64 || !parts[3].All(Uri.IsHexDigit))
            throw new InvalidDataException("Manifesto de atualização inválido.");
        return new(version, size, parts[3].ToUpperInvariant(), notes);
    }

    internal bool Matches(Stream file) =>
        file.Length == Size && Convert.ToHexString(SHA256.HashData(file)) == Hash;
}
