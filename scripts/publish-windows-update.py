"""Publish an immutable pair of LAB Windows packages and then their signed manifest."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

parser = argparse.ArgumentParser(description=__doc__)
for argument in ("version", "engine", "installer", "directory", "signing_key"):
    parser.add_argument(argument, type=str if argument == "version" else Path)
parser.add_argument("--notes", required=True, help="Descrição da versão exibida ao colaborador")
args = parser.parse_args()
if not args.notes.strip() or len(args.notes) > 600 or not args.notes.isprintable():
    parser.error("Expected 1–600 printable characters for release notes")
if not re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", args.version):
    parser.error("Expected a numeric three-part version")
public = Path(__file__).resolve().parents[1] / "desktop/UaiSuporte.Service/windows-lab-public.pem"
if subprocess.check_output(["openssl", "pkey", "-in", args.signing_key, "-pubout"]).strip() != public.read_bytes().strip():
    parser.error("Signing key does not match the LAB receiver")
if args.installer.name != f"UaiSuporte-Setup-{args.version}-Lab.exe" or args.engine.name != "UaiSuporte.Setup.exe":
    parser.error("Unexpected build artifact names")

def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def publish_package(source, name, staging):
    target = args.directory / name
    temporary = staging / name
    shutil.copyfile(source, temporary)
    temporary.chmod(0o644)
    try:
        os.link(temporary, target)
    except FileExistsError:
        if digest(target) != digest(temporary):
            raise ValueError(f"Existing package differs: {name}")
    return temporary

with tempfile.TemporaryDirectory(dir=args.directory) as scratch:
    staging = Path(scratch)
    package = publish_package(args.engine, f"update-{args.version}-win-x64.exe", staging)
    publish_package(args.installer, args.installer.name, staging)
    message = f"UaiSuporte-LAB-win-x64 {args.version} {package.stat().st_size} {digest(package)}\n{args.notes}"
    signature = subprocess.check_output(["openssl", "dgst", "-sha256", "-sign", args.signing_key], input=message.encode())
    manifest = json.dumps(dict(message=message, signature=base64.b64encode(signature).decode()))
    for name, content in [("windows-version.txt", args.version), ("update-choice-win-x64.json", manifest)]:
        temporary = staging / name
        temporary.write_text(content + "\n", encoding="utf-8")
        temporary.chmod(0o644)
        os.replace(temporary, args.directory / name)
