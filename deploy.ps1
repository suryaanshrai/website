param (
    [switch]$SkipTts
)

# Anchor everything to the script's own folder so this works no matter
# which worktree/directory it's sitting in (quartz, quartz-v5, etc.)
$RepoRoot = $PSScriptRoot
$SourcePath = "D:\COde\My Notebook\Surya\Website"

# --- 1. UPDATE WEBSITE CONTENT ---
# Without this, a moved vault empties content\ and the sync below publishes an empty site.
if (-not (Test-Path "$SourcePath\index.md")) { throw "No notes found at $SourcePath. Nothing was changed." }
if (Test-Path "$RepoRoot\content") { Remove-Item "$RepoRoot\content\*" -Recurse -Force }
else { New-Item -Type Directory "$RepoRoot\content" | Out-Null }

Copy-Item -Path "$SourcePath\*" -Destination "$RepoRoot\content\" -Recurse -Force

# Obsidian writes links from the vault's root; the site's root is this folder.
# .NET file calls: Windows PowerShell's Get-Content would garble UTF-8.
foreach ($note in Get-ChildItem "$RepoRoot\content" -Recurse -Filter *.md) {
    $text = [IO.File]::ReadAllText($note.FullName)
    $fixed = $text -replace '\[\[Surya/Website/((?:[^\]|]*/)?([^\]|/]+))\]\]', '[[$1|$2]]' -replace '\[\[Surya/Website/', '[['
    if ($fixed -cne $text) { [IO.File]::WriteAllText($note.FullName, $fixed) }
}

# Narration is recorded by the GitHub deploy workflow (scripts/narrate.ts), which commits the
# MP3s to quartz\static\audios. The sync below pulls them.

# # Final Sync
# (calling node directly instead of `npx quartz sync` - npx resolves the
# bare command to the npx.ps1 shim, which execution policy silently blocks
# in some PowerShell hosts, e.g. Windows PowerShell 5.1 via Update-Site)
Set-Location $RepoRoot
node "$RepoRoot\quartz\bootstrap-cli.mjs" sync
