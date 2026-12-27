param([switch]$WatchOnly)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe).Source
$vite = Join-Path $root 'node_modules\vite\bin\vite.js'
if (!(Test-Path -LiteralPath $vite)) { throw 'Missing Vite. Install the project dependencies first.' }

function Start-GameListener($address, $port, $entry, $options) {
    $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue |
        Where-Object { $_.LocalAddress -in @($address, '::', '0.0.0.0') } |
        Select-Object -First 1
    if ($listener) {
        $owner = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
        if (!$owner.CommandLine -or !$owner.CommandLine.Contains($entry)) {
            throw "Port $port is already used by PID $($listener.OwningProcess). No process was stopped."
        }
        return
    }
    $log = Join-Path $env:TEMP "fantasy-strategy-$port-$($address.Replace(':','_'))"
    $process = Start-Process -FilePath $node -ArgumentList "`"$entry`" $options" -WorkingDirectory $root `
        -WindowStyle Hidden -PassThru -RedirectStandardOutput "$log.out.log" -RedirectStandardError "$log.err.log"
    for ($i=0; $i -lt 40; $i++) {
        if ($process.HasExited) { throw "Startup failed. See $log.err.log" }
        if (Get-NetTCPConnection -State Listen -OwningProcess $process.Id -LocalPort $port -ErrorAction SilentlyContinue) { return }
        Start-Sleep -Milliseconds 250
    }
    throw "Still waiting for port $port. See $log.out.log and $log.err.log"
}

function Start-FrontendBuildWatcher {
    # The server on 3000 serves web-vue-dist. The Vite listener on 5173 does not write it.
    $watcher = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
        $_.CommandLine -and $_.CommandLine.Contains($root) -and
        $_.CommandLine -match 'vite\.js"?\s+build\s' -and $_.CommandLine -match '\s--watch(\s|$)'
    } | Select-Object -First 1
    if (!$watcher) {
        $log = Join-Path $env:TEMP 'fantasy-strategy-3000-watch'
        $watcher = Start-Process -FilePath $node -ArgumentList "`"$vite`" build --mode watch --watch --config frontend/vite.config.mjs" `
            -WorkingDirectory $root -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput "$log.out.log" -RedirectStandardError "$log.err.log"
        if ($watcher.WaitForExit(1000)) { throw "Build watcher failed. See $log.err.log" }
        $watcherId = $watcher.Id
    } else {
        $watcherId = $watcher.ProcessId
    }
    Write-Host "Local  http://localhost:3000/ (auto build, PID $watcherId)"
}

if ($WatchOnly) {
    Start-FrontendBuildWatcher
    return
}

$env:HOST = '::1'
$env:PORT = '3000'
Start-GameListener '::1' 3000 (Join-Path $root 'server.js') ''
Start-FrontendBuildWatcher
$options = '--mode teston --config frontend/vite.config.mjs --port 5173 --strictPort --host'
Start-GameListener '::1' 5173 $vite "$options ::1"
Write-Host 'PC     http://localhost:5173/'

$lan = Get-NetIPConfiguration | Where-Object IPv4DefaultGateway |
    ForEach-Object { $_.IPv4Address.IPAddress } |
    Where-Object { $_ -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' } |
    Select-Object -First 1
if ($lan) {
    Start-GameListener $lan 5173 $vite "$options $lan"
    Write-Host "Wi-Fi  http://${lan}:5173/"
}
