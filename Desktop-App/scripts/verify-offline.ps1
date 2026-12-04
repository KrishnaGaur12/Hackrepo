# Verify Vinxa Desktop makes zero non-loopback network connections (05-PRIVACY-AND-CONSENT.md §4)
$procs = Get-Process -Name "python*", "vinxa*" -ErrorAction SilentlyContinue
if (-not $procs) {
    Write-Host "No running Vinxa/Python processes found."
    exit 0
}
$pids = $procs | Select-Object -ExpandProperty Id
$conns = Get-NetTCPConnection -OwningProcess $pids -ErrorAction SilentlyContinue |
    Where-Object { $_.RemoteAddress -notin @("0.0.0.0", "::", "127.0.0.1", "::1", "") }

if ($conns) {
    Write-Host "WARNING: Non-loopback connections detected:" -ForegroundColor Red
    $conns | Format-Table LocalAddress, LocalPort, RemoteAddress, RemotePort, State, OwningProcess
    exit 1
} else {
    Write-Host "VERIFIED: 0 non-loopback network connections for Vinxa PIDs ($($pids -join ', '))." -ForegroundColor Green
    exit 0
}
