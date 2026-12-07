# Downloads official ZNO (history/geography) test booklets and answer keys
# from UTSOYAO for local, non-commercial school use.
# Usage: powershell -ExecutionPolicy Bypass -File tools/fetch-official-tests.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$destRoot = Join-Path $root 'assets\official-tests'
$src = 'https://testportal.gov.ua'

$files = @(
  @{subject='history'; year='2016'; kind='test'; url='/wp-content/uploads/2017/01/ist_test_2016.pdf'},
  @{subject='history'; year='2016'; kind='keys'; url='/wp-content/uploads/2017/01/vidpov_ist_2016.pdf'},
  @{subject='history'; year='2017'; kind='test'; url='/wp-content/uploads/2017/06/ist_ukr_test_2017.pdf'},
  @{subject='history'; year='2017'; kind='keys'; url='/wp-content/uploads/2017/01/ist_ukr_vidpov_17.pdf'},
  @{subject='history'; year='2018'; kind='test'; url='/wp-content/uploads/2017/01/Ist_Ukr-Osnovne-ZNO_2018-Zoshyt_1.pdf'},
  @{subject='history'; year='2018'; kind='keys'; url='/wp-content/uploads/2017/01/Ist_Ukr-ZNO_2018-Klyuchi.pdf'},
  @{subject='history'; year='2019'; kind='test'; url='/wp-content/uploads/2019/06/Ist_Ukr-ZNO_2019-Zoshyt_1-1.pdf'},
  @{subject='history'; year='2019'; kind='keys'; url='/wp-content/uploads/2019/06/Ist_Ukr-ZNO_2019-Klyuchi-onovleni.pdf'},
  @{subject='history'; year='2020'; kind='test'; url='/wp-content/uploads/2020/07/Ist_Ukr-ZNO_2020-Zoshyt_1_osnovna-sesiya.pdf'},
  @{subject='history'; year='2020'; kind='keys'; url='/wp-content/uploads/2020/07/Ist_Ukr-ZNO_2020-Klyuchi-osnovna-sesiya.pdf'},
  @{subject='history'; year='2021'; kind='test'; url='/wp-content/uploads/2021/06/Ist_Ukr-ZNO_2021-osn_sesiya.pdf'},
  @{subject='history'; year='2021'; kind='keys'; url='/wp-content/uploads/2021/06/Ist_Ukr-ZNO_2021-Klyuchi.pdf'},
  @{subject='geography'; year='2016'; kind='test'; url='/wp-content/uploads/2017/01/geo_test_2016.pdf'},
  @{subject='geography'; year='2016'; kind='keys'; url='/wp-content/uploads/2017/01/geo_vidpov_2016.pdf'},
  @{subject='geography'; year='2017'; kind='test'; url='/wp-content/uploads/2017/01/geo_test_2017.pdf'},
  @{subject='geography'; year='2017'; kind='keys'; url='/wp-content/uploads/2017/06/geo_vidpovidi_2017.pdf'},
  @{subject='geography'; year='2018'; kind='test'; url='/wp-content/uploads/2017/01/Geografiya-Osnovne-ZNO_2018-Zoshyt_1.pdf'},
  @{subject='geography'; year='2018'; kind='keys'; url='/wp-content/uploads/2018/06/Geografiya-ZNO_2018-Klyuchi.pdf'},
  @{subject='geography'; year='2019'; kind='test'; url='/wp-content/uploads/2019/06/Geografiya-ZNO_2019-Zoshyt_1.pdf'},
  @{subject='geography'; year='2019'; kind='keys'; url='/wp-content/uploads/2019/06/Geografiya-ZNO_2019-Klyuchi.pdf'},
  @{subject='geography'; year='2020'; kind='test'; url='/wp-content/uploads/2020/07/Geografiya-ZNO_2020-Zoshyt_1.pdf'},
  @{subject='geography'; year='2020'; kind='keys'; url='/wp-content/uploads/2020/07/Geografiya-ZNO_2020-Klyuchi_osnovna-sesiya.pdf'},
  @{subject='geography'; year='2021'; kind='test'; url='/wp-content/uploads/2021/06/Geografiya-ZNO_2021-osn_sesiya.pdf'},
  @{subject='geography'; year='2021'; kind='keys'; url='/wp-content/uploads/2021/06/Geografiya-ZNO_2021-Klyuchi.pdf'}
)

foreach ($f in $files) {
  $dir = Join-Path $destRoot $f.subject
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $out = Join-Path $dir ("{0}-{1}.pdf" -f $f.year, $f.kind)
  if (Test-Path $out) { Write-Host "exists $($f.subject) $($f.year) $($f.kind)"; continue }
  $ok = $false
  for ($i = 1; $i -le 3 -and -not $ok; $i++) {
    try {
      Invoke-WebRequest -UseBasicParsing -Uri ($src + $f.url) -OutFile $out -TimeoutSec 90
      $bytes = [System.IO.File]::ReadAllBytes($out)
      if ($bytes.Length -gt 4 -and $bytes[0] -eq 0x25 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x44 -and $bytes[3] -eq 0x46) {
        $ok = $true
        Write-Host ("saved {0} {1} {2} {3} KB" -f $f.subject, $f.year, $f.kind, [math]::Round($bytes.Length/1KB))
      } else {
        Remove-Item $out -Force
        Write-Host "try $i $($f.subject) $($f.year) $($f.kind): not a PDF"
      }
    } catch {
      Write-Host "try $i $($f.subject) $($f.year) $($f.kind): $($_.Exception.Message)"
      Start-Sleep -Seconds (2 * $i)
    }
  }
  if (-not $ok) { Write-Host "FAILED $($f.subject) $($f.year) $($f.kind)" }
}
