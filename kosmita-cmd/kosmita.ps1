# Kosmita CMD - lightweight terminal client for KosmitaAI
# Run from CMD:
# powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression (Invoke-RestMethod 'https://raw.githubusercontent.com/placuszekpl/kosmitaai/main/kosmita-cmd/kosmita.ps1')"

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$ApiUrl = "https://kosmitaai.mazurkazimierz17.workers.dev/"
$Language = "pl"
$Contents = @()

function Show-Banner {
    Clear-Host
    $Host.UI.RawUI.WindowTitle = "Kosmita CMD"
    Write-Host ""
    Write-Host "  KOSMITA CMD" -ForegroundColor Magenta
    Write-Host "  Terminal AI powered by KosmitaAI" -ForegroundColor DarkGray
    Write-Host "  --------------------------------" -ForegroundColor DarkGray
    Write-Host "  Wpisz /help, aby zobaczyc komendy." -ForegroundColor Gray
    Write-Host ""
}

function Show-Help {
    Write-Host ""
    Write-Host "Dostepne komendy:" -ForegroundColor Magenta
    Write-Host "  /help       - pokaz pomoc"
    Write-Host "  /clear      - wyczysc ekran"
    Write-Host "  /new        - rozpocznij nowa rozmowe"
    Write-Host "  /lang pl    - jezyk polski"
    Write-Host "  /lang en    - jezyk angielski"
    Write-Host "  /lang es    - jezyk hiszpanski"
    Write-Host "  /lang ru    - jezyk rosyjski"
    Write-Host "  /exit       - zakoncz program"
    Write-Host ""
}

Show-Banner

while ($true) {
    $question = Read-Host "Ty"
    if ([string]::IsNullOrWhiteSpace($question)) { continue }

    switch -Regex ($question.Trim()) {
        '^/exit$' { Write-Host "Do zobaczenia! 👋" -ForegroundColor Magenta; return }
        '^/help$' { Show-Help; continue }
        '^/clear$' { Show-Banner; continue }
        '^/new$' { $Contents = @(); Write-Host "Rozpoczeto nowa rozmowe." -ForegroundColor DarkGray; continue }
        '^/lang\s+(pl|en|es|ru)$' {
            $Language = $Matches[1]
            Write-Host "Jezyk ustawiony: $Language" -ForegroundColor DarkGray
            continue
        }
        '^/lang\b' {
            Write-Host "Uzycie: /lang pl|en|es|ru" -ForegroundColor Yellow
            continue
        }
    }

    $Contents += @{
        role = "user"
        parts = @(@{ text = $question })
    }

    if ($Contents.Count -gt 20) {
        $Contents = @($Contents | Select-Object -Last 20)
        if ($Contents.Count -gt 0 -and $Contents[0].role -eq "model") {
            $Contents = @($Contents | Select-Object -Skip 1)
        }
    }

    Write-Host ""
    Write-Host "KosmitaAI: " -NoNewline -ForegroundColor Magenta

    try {
        $payload = @{
            contents = $Contents
            language = $Language
        } | ConvertTo-Json -Depth 20 -Compress

        $response = Invoke-RestMethod -Uri $ApiUrl -Method Post -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 90

        $answer = [string]$response.text
        if ([string]::IsNullOrWhiteSpace($answer)) {
            Write-Host "AI zwrocilo pusta odpowiedz." -ForegroundColor Yellow
        } else {
            Write-Host $answer -ForegroundColor Gray
            $Contents += @{
                role = "model"
                parts = @(@{ text = $answer })
            }
        }
    }
    catch {
        $message = $_.Exception.Message
        try {
            if ($_.ErrorDetails.Message) {
                $details = $_.ErrorDetails.Message | ConvertFrom-Json
                if ($details.error) { $message = [string]$details.error }
            }
        } catch {}
        Write-Host "Blad polaczenia: $message" -ForegroundColor Red
        Write-Host "Sprawdz internet i sprobuj ponownie." -ForegroundColor DarkGray
    }

    Write-Host ""
}
