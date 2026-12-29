Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "..\miniprogram\assets"
if (-not (Test-Path $outDir)) {
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

function New-Canvas {
  $bmp = New-Object System.Drawing.Bitmap(81, 81, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  return @($bmp, $g)
}

function New-RoundRectPath($x, $y, $w, $h, $r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function New-Pen($hex, $width) {
  $color = [System.Drawing.ColorTranslator]::FromHtml($hex)
  $pen = New-Object System.Drawing.Pen($color, $width)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
  return $pen
}

function New-Brush($hex) {
  $color = [System.Drawing.ColorTranslator]::FromHtml($hex)
  return New-Object System.Drawing.SolidBrush($color)
}

function Save-Icon($bmp, $g, $name) {
  $path = Join-Path $outDir $name
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
  Write-Host "Generated $name"
}

function Draw-NoteIcon($name, $strokeHex, $accentHex, $filled) {
  $pair = New-Canvas
  $bmp = $pair[0]; $g = $pair[1]
  $pen = New-Pen $strokeHex 4.2
  $accentPen = New-Pen $accentHex 3.8
  $paperPath = New-RoundRectPath 19 14 43 53 7
  if ($filled) {
    $fillBrush = New-Brush "#EBF2F6"
    $g.FillPath($fillBrush, $paperPath)
    $fillBrush.Dispose()
  }
  $g.DrawPath($pen, $paperPath)
  # Text lines inside stationery
  $g.DrawLine($accentPen, 30, 30, 51, 30)
  $g.DrawLine($pen, 30, 41, 51, 41)
  $g.DrawLine($pen, 30, 52, 43, 52)
  # Little seal dot on active icon
  if ($filled) {
    $sealBrush = New-Brush "#B5473A"
    $g.FillEllipse($sealBrush, 47, 48, 7, 7)
    $sealBrush.Dispose()
  }
  $paperPath.Dispose()
  $pen.Dispose()
  $accentPen.Dispose()
  Save-Icon $bmp $g $name
}

function Draw-CalIcon($name, $strokeHex, $accentHex, $filled) {
  $pair = New-Canvas
  $bmp = $pair[0]; $g = $pair[1]
  $pen = New-Pen $strokeHex 4.2
  $accentPen = New-Pen $accentHex 3.8
  $bodyPath = New-RoundRectPath 15 20 51 46 8
  if ($filled) {
    $fillBrush = New-Brush "#EBF2F6"
    $g.FillPath($fillBrush, $bodyPath)
    $fillBrush.Dispose()
  }
  $g.DrawPath($pen, $bodyPath)
  # Top header line & rings
  $g.DrawLine($pen, 15, 34, 66, 34)
  $g.DrawLine($pen, 29, 13, 29, 25)
  $g.DrawLine($pen, 52, 13, 52, 25)
  # Mood dots inside calendar
  $dotBrush = New-Brush $accentHex
  $g.FillEllipse($dotBrush, 25, 42, 7, 7)
  $g.FillEllipse($dotBrush, 37, 42, 7, 7)
  $g.FillEllipse($dotBrush, 49, 42, 7, 7)
  if ($filled) {
    $warmBrush = New-Brush "#D9A48F"
    $g.FillEllipse($warmBrush, 25, 53, 7, 7)
    $warmBrush.Dispose()
    $g.FillEllipse($dotBrush, 37, 53, 7, 7)
  } else {
    $g.FillEllipse($dotBrush, 25, 53, 7, 7)
    $g.FillEllipse($dotBrush, 37, 53, 7, 7)
  }
  $dotBrush.Dispose()
  $bodyPath.Dispose()
  $pen.Dispose()
  $accentPen.Dispose()
  Save-Icon $bmp $g $name
}

function Draw-MineIcon($name, $strokeHex, $accentHex, $filled) {
  $pair = New-Canvas
  $bmp = $pair[0]; $g = $pair[1]
  $pen = New-Pen $strokeHex 4.2
  $accentPen = New-Pen $accentHex 3.8
  if ($filled) {
    $fillBrush = New-Brush "#EBF2F6"
    $g.FillEllipse($fillBrush, 28, 16, 25, 25)
    $fillBrush.Dispose()
  }
  # Head circle
  $g.DrawEllipse($pen, 28, 16, 25, 25)
  # Shoulder arc
  $arcPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $arcPath.AddArc(16, 46, 49, 36, 192, 156)
  if ($filled) {
    $g.DrawPath($accentPen, $arcPath)
  } else {
    $g.DrawPath($pen, $arcPath)
  }
  # Tiny cloud/island dot accent on active
  if ($filled) {
    $dotBrush = New-Brush "#8DA68A"
    $g.FillEllipse($dotBrush, 56, 18, 7, 7)
    $dotBrush.Dispose()
  }
  $arcPath.Dispose()
  $pen.Dispose()
  $accentPen.Dispose()
  Save-Icon $bmp $g $name
}

Draw-NoteIcon "tab-note.png" "#9A9FA3" "#9A9FA3" $false
Draw-NoteIcon "tab-note-active.png" "#2F3437" "#7C9DB2" $true

Draw-CalIcon "tab-cal.png" "#9A9FA3" "#9A9FA3" $false
Draw-CalIcon "tab-cal-active.png" "#2F3437" "#7C9DB2" $true

Draw-MineIcon "tab-mine.png" "#9A9FA3" "#9A9FA3" $false
Draw-MineIcon "tab-mine-active.png" "#2F3437" "#7C9DB2" $true
