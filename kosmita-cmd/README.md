# Kosmita CMD

Kosmita CMD is a lightweight PowerShell terminal client for the KosmitaAI Cloudflare Worker API.

## Run directly from Windows CMD

No Python, package installation, or local project download is required. Open CMD and paste:

\`\`\`cmd
powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression (Invoke-RestMethod 'https://raw.githubusercontent.com/placuszekpl/kosmitaai/main/kosmita-cmd/kosmita.ps1')"
\`\`\`

The script is downloaded from this repository and run in the current PowerShell process. It does not save an installer or executable to disk.

## Commands

- \`/help\` - show commands
- \`/clear\` - clear the screen
- \`/new\` - start a fresh conversation
- \`/lang pl\`, \`/lang en\`, \`/lang es\`, \`/lang ru\` - select response language
- \`/exit\` - quit

## How it works

The client sends chat messages to the public KosmitaAI API at \`https://kosmitaai.mazurkazimierz17.workers.dev/\`. No API key is embedded in the script.

## Note

Windows does not automatically recognize a brand-new command named \`kosmita\` on a clean computer. The one-line CMD command above launches Kosmita CMD without installing a permanent command or changing PATH.
