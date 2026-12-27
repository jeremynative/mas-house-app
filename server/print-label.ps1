# Draws an artwork label at any size and (with -Print) sends it to a Windows printer.
# Called by station.js. Lines come from a UTF-8 JSON file: ["Artist","Title, Year","Medium","Size","Inventory Number: 123"]
param(
  [Parameter(Mandatory=$true)][string]$LinesFile,
  [Parameter(Mandatory=$true)][double]$WidthIn,
  [Parameter(Mandatory=$true)][double]$HeightIn,
  [string]$Printer = '',
  [string]$PreviewPath = '',
  [switch]$Print
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$parsed = Get-Content -Raw -Encoding UTF8 $LinesFile | ConvertFrom-Json
$lines = @($parsed | ForEach-Object { [string]$_ })
$W = [int]($WidthIn * 100); $H = [int]($HeightIn * 100)   # hundredths of an inch

function Draw-Label($g) {
  $u = [System.Drawing.GraphicsUnit]::World
  $margin = [Math]::Max(8, [Math]::Min($W, $H) * 0.08)
  $boxW = $W - 2 * $margin; $boxH = $H - 2 * $margin
  $fmt = New-Object System.Drawing.StringFormat
  # Largest text size at which every wrapped line still fits the label.
  $size = [Math]::Min(40, $boxH / 2)
  while ($size -gt 5) {
    $total = 0
    for ($i = 0; $i -lt $lines.Count; $i++) {
      $st = if ($i -eq 0) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
      $f = New-Object System.Drawing.Font('Arial', $size, $st, $u)
      $total += $g.MeasureString([string]$lines[$i], $f, [int]$boxW, $fmt).Height
      $f.Dispose()
    }
    if ($total -le $boxH) { break }
    $size -= 0.5
  }
  $y = $margin + ($boxH - $total) / 2
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $st = if ($i -eq 0) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
    $f = New-Object System.Drawing.Font('Arial', $size, $st, $u)
    $rect = New-Object System.Drawing.RectangleF($margin, $y, $boxW, $boxH)
    $g.DrawString([string]$lines[$i], $f, [System.Drawing.Brushes]::Black, $rect, $fmt)
    $y += $g.MeasureString([string]$lines[$i], $f, [int]$boxW, $fmt).Height
    $f.Dispose()
  }
}

if ($PreviewPath) {
  $scale = 3
  $bmp = New-Object System.Drawing.Bitmap(($W * $scale), ($H * $scale))
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White); $g.ScaleTransform($scale, $scale)
  $g.TextRenderingHint = 'AntiAlias'
  Draw-Label $g
  $bmp.Save($PreviewPath, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
}
if ($Print) {
  if (-not $Printer) { throw 'No printer named.' }
  $pd = New-Object System.Drawing.Printing.PrintDocument
  $pd.PrinterSettings.PrinterName = $Printer
  if (-not $pd.PrinterSettings.IsValid) { throw "Printer not found: $Printer" }
  $pd.DocumentName = "Ma's House artwork label"
  $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize('Label', $W, $H)
  $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
  $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController
  $pd.add_PrintPage({ param($s, $e)
    $e.Graphics.TextRenderingHint = 'SingleBitPerPixelGridFit'
    Draw-Label $e.Graphics; $e.HasMorePages = $false })
  $pd.Print()
}
'ok'
