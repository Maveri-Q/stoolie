# Run from the project folder: powershell -File scripts/make-icons.ps1 -Out assets/images
# Draws the Stoolie pigeon at every size the app needs. Shapes are in a 160 x 160 "tile" space.
param([string]$Out)
Add-Type -AssemblyName System.Drawing
$INK = [System.Drawing.ColorTranslator]::FromHtml('#0E1422')
$BODY = [System.Drawing.ColorTranslator]::FromHtml('#E9ECF2')
$BEAK = [System.Drawing.ColorTranslator]::FromHtml('#9097A5')
$BLUE = [System.Drawing.ColorTranslator]::FromHtml('#2F6BEA')
$LILAC = [System.Drawing.ColorTranslator]::FromHtml('#B9A6F5')
$PEACH = [System.Drawing.ColorTranslator]::FromHtml('#F6B89B')
$WHITE = [System.Drawing.Color]::White
$CLEAR = [System.Drawing.Color]::Transparent

function P([double]$x, [double]$y) { New-Object System.Drawing.PointF ([float]$x), ([float]$y) }
# Quadratic curve as a cubic one (GDI+ only has cubic curves).
function AddQuad($path, $x0, $y0, $x1, $y1, $x2, $y2) {
  $path.AddBezier((P $x0 $y0), (P ($x0 + 2/3*($x1-$x0)) ($y0 + 2/3*($y1-$y0))), (P ($x2 + 2/3*($x1-$x2)) ($y2 + 2/3*($y1-$y2))), (P $x2 $y2))
}

# Head + neck + chest. $bottom: how far down the body runs (past the tile edge for bleed).
function BodyPath([double]$bottom) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.FillMode = [System.Drawing.Drawing2D.FillMode]::Winding
  $p.StartFigure()
  $p.AddLine((P 66 64), (P 111 68))
  $p.AddBezier((P 111 68), (P 126 88), (P 148 118), (P 142 170))
  $p.AddLine((P 142 170), (P 146 $bottom))
  $p.AddLine((P 146 $bottom), (P 38 $bottom))
  $p.AddLine((P 38 $bottom), (P 42 170))
  $p.AddBezier((P 42 170), (P 46 130), (P 58 100), (P 66 64))
  $p.CloseFigure()
  $p.AddEllipse([float](89-25), [float](57-25), [float]50, [float]50)
  $p
}

function Pen($color, $w) { $pen = New-Object System.Drawing.Pen $color, ([float]$w); $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen }

# Draws the pigeon. $mono: one colour only (Android themed icons), eye cut out.
function DrawPigeon($g, [double]$bottom, [bool]$mono) {
  $fill = if ($mono) { $WHITE } else { $BODY }
  $bodyPath = BodyPath $bottom
  $g.FillPath((New-Object System.Drawing.SolidBrush $fill), $bodyPath)
  # Beak
  $beakPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $beakPath.AddPolygon([System.Drawing.PointF[]]@((P 112 49), (P 135 58.5), (P 112 66)))
  $g.FillPath((New-Object System.Drawing.SolidBrush ($(if ($mono) { $WHITE } else { $BEAK }))), $beakPath)
  if (-not $mono) {
    # Neck shimmer, kept inside the body.
    $old = $g.Clip
    $g.SetClip($bodyPath)
    $b1 = New-Object System.Drawing.Drawing2D.GraphicsPath; AddQuad $b1 50 104 88 120 130 99
    $g.DrawPath((Pen $LILAC 9), $b1)
    $b2 = New-Object System.Drawing.Drawing2D.GraphicsPath; AddQuad $b2 46 119 90 135 136 113
    $g.DrawPath((Pen $PEACH 7), $b2)
    $g.Clip = $old
    $g.FillEllipse((New-Object System.Drawing.SolidBrush $BLUE), [float](97-8.5), [float](55-8.5), [float]17, [float]17)
    $g.FillEllipse((New-Object System.Drawing.SolidBrush $WHITE), [float](99.6-2.6), [float](52.4-2.6), [float]5.2, [float]5.2)
  } else {
    $g.CompositingMode = 'SourceCopy'
    $g.FillEllipse((New-Object System.Drawing.SolidBrush $CLEAR), [float](97-8.5), [float](55-8.5), [float]17, [float]17)
    $g.CompositingMode = 'SourceOver'
  }
}

function NewCanvas($size) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
  $g.Clear($CLEAR)
  @($bmp, $g)
}

function RoundRect([double]$x, [double]$y, [double]$w, [double]$h, [double]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc([float]$x, [float]$y, [float]$d, [float]$d, 180, 90)
  $p.AddArc([float]($x + $w - $d), [float]$y, [float]$d, [float]$d, 270, 90)
  $p.AddArc([float]($x + $w - $d), [float]($y + $h - $d), [float]$d, [float]$d, 0, 90)
  $p.AddArc([float]$x, [float]($y + $h - $d), [float]$d, [float]$d, 90, 90)
  $p.CloseFigure(); $p
}

# Full square icon: ink background, tile = whole image.
function SquareIcon($file, $size) {
  $bmp, $g = NewCanvas $size
  $g.Clear($INK)
  $g.ScaleTransform([float]($size / 160), [float]($size / 160))
  DrawPigeon $g 170 $false
  $bmp.Save($file); $g.Dispose(); $bmp.Dispose()
}

# Rounded tile on a transparent background (splash, store, README).
function TileIcon($file, $size) {
  $bmp, $g = NewCanvas $size
  $g.ScaleTransform([float]($size / 160), [float]($size / 160))
  $tile = RoundRect 0 0 160 160 38
  $g.FillPath((New-Object System.Drawing.SolidBrush $INK), $tile)
  $g.SetClip($tile)
  DrawPigeon $g 170 $false
  $bmp.Save($file); $g.Dispose(); $bmp.Dispose()
}

# Android adaptive icon layers: 108dp canvas, the launcher shows about the middle 72dp.
function AdaptiveLayer($file, $size, [string]$kind) {
  $bmp, $g = NewCanvas $size
  if ($kind -eq 'background') { $g.Clear($INK) }
  else {
    $tilePx = $size * 72 / 108
    $off = ($size - $tilePx) / 2
    $g.TranslateTransform([float]$off, [float]$off)
    $g.ScaleTransform([float]($tilePx / 160), [float]($tilePx / 160))
    DrawPigeon $g 260 ($kind -eq 'mono')
  }
  $bmp.Save($file); $g.Dispose(); $bmp.Dispose()
}

New-Item -ItemType Directory -Force $Out | Out-Null
SquareIcon (Join-Path $Out 'icon.png') 1024
SquareIcon (Join-Path $Out 'favicon.png') 48
SquareIcon (Join-Path $Out "wallet-icon.png") 256
TileIcon (Join-Path $Out 'splash-icon.png') 1024
AdaptiveLayer (Join-Path $Out 'android-icon-foreground.png') 1024 'foreground'
AdaptiveLayer (Join-Path $Out 'android-icon-background.png') 1024 'background'
AdaptiveLayer (Join-Path $Out 'android-icon-monochrome.png') 1024 'mono'
"done"
