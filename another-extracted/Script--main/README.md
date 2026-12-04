# PDF dropper bundle

Generates an encrypted, certified PDF carrying a mounted-ISO payload that drops a
signed C# stager, which loads an in-memory credential harvester.

## Prerequisites

    apt install mono-devel openssl osslsigncode genisoimage qpdf python3 unzip curl
    # ConfuserEx2 CLI on PATH as ConfuserEx.CLI.exe

## Build

    chmod +x build.sh
    ./build.sh

Output: Invoice_0412_signed.pdf

## Edit first

* C2 in build.sh AND in src/stager.cs AND in src/implant.cs (hardcoded)
* PDFPW in build.sh
* src/pdf_dropper.py URL argument, if the landing page moves

## Pipeline

    cert -> sqlite -> decoy.pdf -> compile -> obfuscate -> sign -> iso -> pdf -> encrypt -> verify

## Verify

    pdfid.py Invoice_0412_signed.pdf
    DefenderCheck build/Invoice_2026.exe
    qpdf --show-encryption Invoice_0412_signed.pdf

## Deploy

Upload build/invoice.iso to C2/s/invoice.bin, build/implant.dll to C2/s/p.bin,
build/setup.exe to C2/s/setup.bin. Then VT, then send.

See build.sh comments for the signtool (Windows) equivalent of osslsigncode.
