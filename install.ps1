# Humus installer for Windows (PowerShell 5.1+).
#
#   irm https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install.ps1 | iex
#
# Downloads the prebuilt humus-windows-<arch>.zip for this machine from a humus-v* GitHub
# Release, verifies SHA256SUMS when available, installs humus.exe to %USERPROFILE%\.opencode\bin,
# and adds that directory to the user PATH.
#
# Options (build a script block to pass them):
#   $s = [scriptblock]::Create((irm https://raw.githubusercontent.com/OmarIsmail9990/openhumus/dev/install.ps1))
#   & $s -Version humus-v1.0.0        # pin a release (humus-v prefix, v prefix, or bare)
#   & $s -NoModifyPath                # do not edit the user PATH
param(
    [string]$Version = $env:VERSION,
    [switch]$NoModifyPath
)

function Invoke-HumusInstall {
    param(
        [string]$Version,
        [switch]$NoModifyPath
    )

    $ErrorActionPreference = "Stop"

    function Write-Info($Message) { Write-Host $Message }
    function Write-Err($Message) { Write-Host $Message -ForegroundColor Red }
    function Write-Muted($Message) { Write-Host $Message -ForegroundColor DarkGray }
    function Fail($Message) {
        Write-Host $Message -ForegroundColor Red
        throw "humus install failed"
    }

    $repo = "OmarIsmail9990/openhumus"

    # --- Detect the target --------------------------------------------------
    $archRaw = $env:PROCESSOR_ARCHITECTURE
    if ($env:PROCESSOR_ARCHITEW6432) { $archRaw = $env:PROCESSOR_ARCHITEW6432 }
    $arch = switch ($archRaw) {
        "AMD64" { "x64" }
        "ARM64" { "arm64" }
        default { $null }
    }
    if (-not $arch) {
        Fail "Unsupported Windows architecture: $archRaw"
    }

    # Baseline = x64 without AVX2. Feature 40 is PF_AVX2_INSTRUCTIONS_AVAILABLE.
    $needsBaseline = $false
    if ($arch -eq "x64") {
        try {
            Add-Type -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(int feature);' -Name Kernel32 -Namespace Win32 | Out-Null
            if (-not [Win32.Kernel32]::IsProcessorFeaturePresent(40)) { $needsBaseline = $true }
        } catch {
            $needsBaseline = $true
        }
    }

    $target = "windows-$arch"
    if ($needsBaseline) { $target = "$target-baseline" }

    # --- Resolve the version ------------------------------------------------
    if (-not $Version) {
        $releases = $null
        try {
            $releases = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases?per_page=100" -Headers @{ "User-Agent" = "humus-installer" }
        } catch {
            Fail "Failed to look up Humus releases: $_"
        }
        $Version = ($releases | Where-Object { $_.tag_name -like "humus-v*" } | Select-Object -First 1).tag_name
        if (-not $Version) {
            Write-Err "No published Humus release found."
            Write-Muted "See https://github.com/$repo/releases"
            throw "humus install failed"
        }
    }
    $Version = $Version -replace '^humus-', '' -replace '^v', ''
    if (-not $Version) {
        Fail "Could not parse the requested version."
    }

    $tag = "humus-v$Version"
    $file = "humus-$target.zip"
    $baseUrl = "https://github.com/$repo/releases/download/$tag"
    $url = "$baseUrl/$file"

    Write-Info ""
    Write-Muted "Installing Humus version: $Version ($target)"

    # --- Download -----------------------------------------------------------
    $tmp = Join-Path $env:TEMP "humus_install_$([guid]::NewGuid().ToString('N'))"
    New-Item -ItemType Directory -Path $tmp -Force | Out-Null
    try {
        $previousProgress = $ProgressPreference
        $ProgressPreference = "SilentlyContinue"
        try {
            Invoke-WebRequest -Uri $url -OutFile (Join-Path $tmp $file) -UseBasicParsing
        } catch {
            $status = $null
            if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
            if ($status -eq 404) {
                Write-Err "Humus v$Version is not available for $target."
                Write-Muted "Available releases: https://github.com/$repo/releases"
                throw "humus install failed"
            }
            Fail "Download failed: $_"
        } finally {
            $ProgressPreference = $previousProgress
        }

        # --- Verify ---------------------------------------------------------
        $sums = $null
        try {
            $sums = (Invoke-WebRequest -Uri "$baseUrl/SHA256SUMS" -UseBasicParsing).Content
        } catch {
            $sums = $null
        }
        if (-not $sums) {
            Write-Muted "No published checksum for $file; skipping verification."
        } else {
            $line = ($sums -split "\r?\n" | Where-Object { $_ -match "\s$([regex]::Escape($file))$" } | Select-Object -First 1)
            if (-not $line) {
                Write-Muted "No published checksum for $file; skipping verification."
            } else {
                $expected = (($line.Trim() -split '\s+')[0]).ToLower()
                $actual = (Get-FileHash -Algorithm SHA256 -Path (Join-Path $tmp $file)).Hash.ToLower()
                if ($expected -ne $actual) {
                    Fail "Checksum mismatch for $file (expected $expected, got $actual)."
                }
                Write-Muted "Verified $file checksum."
            }
        }

        # --- Extract --------------------------------------------------------
        Expand-Archive -Path (Join-Path $tmp $file) -DestinationPath $tmp -Force
        $exe = Join-Path $tmp "humus.exe"
        if (-not (Test-Path $exe)) {
            Fail "The downloaded archive did not contain humus.exe."
        }

        $installDir = Join-Path $env:USERPROFILE ".opencode\bin"
        New-Item -ItemType Directory -Path $installDir -Force | Out-Null
        Copy-Item -Path $exe -Destination (Join-Path $installDir "humus.exe") -Force
    } finally {
        Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }

    # --- PATH ---------------------------------------------------------------
    if (-not $NoModifyPath) {
        $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
        if (-not $userPath) { $userPath = "" }
        $parts = @($userPath -split ';' | Where-Object { $_ })
        if ($parts -notcontains $installDir) {
            [Environment]::SetEnvironmentVariable("Path", (($parts + $installDir) -join ';'), "User")
            Write-Muted "Added $installDir to your user PATH."
        }
        if (($env:Path -split ';') -notcontains $installDir) {
            $env:Path = "$env:Path;$installDir"
        }
    }

    Write-Info ""
    Write-Muted "Humus is installed, to start:"
    Write-Info ""
    Write-Info "  humus --version"
    Write-Info "  humus"
    Write-Info ""
    Write-Muted "Open a new terminal if 'humus' is not found yet."
    Write-Muted "For more information visit https://github.com/$repo#readme"
    Write-Info ""
}

Invoke-HumusInstall -Version $Version -NoModifyPath:$NoModifyPath
