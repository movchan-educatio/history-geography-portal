$ErrorActionPreference = 'Stop'
$dir = 'C:\Users\USER_UA\Desktop\Нова папка\history-geography-portal\assets\official-tests\nmt'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$base = 'https://lv.testportal.gov.ua/wp-content/arhiv'
$files = @(
  @{ name = 'history-2025-session2.pdf';   url = "$base/2025/2025_his-2.pdf" },
  @{ name = 'geography-2025-session2.pdf'; url = "$base/2025/2025_geo-2.pdf" },
  @{ name = 'history-2024-session1.pdf';   url = "$base/2024/2024_hist-1.pdf" },
  @{ name = 'history-2024-session2.pdf';   url = "$base/2024/2024_hist-2.pdf" },
  @{ name = 'geography-2024-session1.pdf'; url = "$base/2024/2024_geo-1.pdf" },
  @{ name = 'geography-2024-session2.pdf'; url = "$base/2024/2024_geo-2.pdf" },
  @{ name = 'history-2023-session1.pdf';   url = "$base/2023/2023_hist-1.pdf" },
  @{ name = 'history-2023-session2.pdf';   url = "$base/2023/2023_hist-2.pdf" },
  @{ name = 'history-2022-session1.pdf';   url = "$base/2022/2022-his.pdf" }
)
foreach ($f in $files) {
  $out = Join-Path $dir $f.name
  if (Test-Path $out) { Write-Host "exists $($f.name)"; continue }
  for ($i = 1; $i -le 3; $i++) {
    try {
      Invoke-WebRequest -UseBasicParsing $f.url -OutFile $out -TimeoutSec 90
      $bytes = [System.IO.File]::ReadAllBytes($out)
      if ($bytes.Length -gt 4 -and $bytes[0] -eq 0x25 -and $bytes[1] -eq 0x50) {
        Write-Host ("saved {0} {1} KB" -f $f.name, [math]::Round($bytes.Length/1KB)); break
      }
      Remove-Item $out -Force
      throw 'not a PDF'
    } catch {
      Write-Host "try $i $($f.name): $($_.Exception.Message)"
      Start-Sleep -Seconds (2 * $i)
      if ($i -eq 3) { Write-Host "FAILED $($f.name)" }
    }
  }
}
