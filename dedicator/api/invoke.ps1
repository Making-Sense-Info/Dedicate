# Thin job runner for Dedicator API (Windows): Saxon transform + optional Sparna validate + optional RDF publish.
# Usage:
#   .\invoke.ps1 -InputPath <ddi.xml> -OutputPath <out.ttl> [-Xsl <file>] `
#                [-ShaclJar <jar>] [-Shapes <file|url>] [-Report <report.html>] `
#                [-PublishUrl <url>] [-PublishGraph <iri>] [-PublishMethod PUT|POST]
param(
    [Parameter(Mandatory = $true)]
    [string] $InputPath,

    [Parameter(Mandatory = $true)]
    [string] $OutputPath,

    [string] $Xsl = "",

    [string] $ShaclJar = "",

    [string] $Shapes = "",

    [string] $Report = "",

    [string] $PublishUrl = "",

    [string] $PublishGraph = "",

    [string] $PublishMethod = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Resolve-Path (Join-Path $ScriptDir "..\..")
$Pipeline = Join-Path $Root "ddi-l-to-healthdcat-ap"
$LibDir = Join-Path $Pipeline "lib"
$ShaclCacheDir = Join-Path $LibDir "shacl-cache"
$SaxonVersion = "12.5"
$SaxonJar = Join-Path $LibDir "saxon-he-$SaxonVersion.jar"
$ResolverJar = Join-Path $LibDir "xmlresolver-5.2.2.jar"
$ResolverDataJar = Join-Path $LibDir "xmlresolver-5.2.2-data.jar"
$DefaultXsl = Join-Path $Pipeline "xsl\ddi-lifecycle-to-dcat-ap.xsl"
$DefaultShapesUrl = "https://data.health.europa.eu/healthdcat-ap/releases/release-8/html/shacl/HealthDCAT-AP_validator/config/rdf-validator/ehds/shapes/non-public-shapes.ttl"
$SaxonUrl = if ($env:SAXON_URL) {
    $env:SAXON_URL
} else {
    "https://github.com/Saxonica/Saxon-HE/releases/download/SaxonHE12-5/SaxonHE12-5J.zip"
}

if ([string]::IsNullOrWhiteSpace($Xsl)) { $Xsl = $DefaultXsl }
if ([string]::IsNullOrWhiteSpace($ShaclJar) -and $env:SHACL_JAR) { $ShaclJar = $env:SHACL_JAR }
if ([string]::IsNullOrWhiteSpace($Shapes)) {
    $Shapes = if ($env:SHACL_SHAPES) { $env:SHACL_SHAPES } else { $DefaultShapesUrl }
}
if ([string]::IsNullOrWhiteSpace($PublishUrl) -and $env:RDF_PUBLISH_URL) { $PublishUrl = $env:RDF_PUBLISH_URL }
if ([string]::IsNullOrWhiteSpace($PublishGraph) -and $env:RDF_PUBLISH_GRAPH) { $PublishGraph = $env:RDF_PUBLISH_GRAPH }
if ([string]::IsNullOrWhiteSpace($PublishMethod)) {
    $PublishMethod = if ($env:RDF_PUBLISH_METHOD) { $env:RDF_PUBLISH_METHOD } else { 'PUT' }
}

if (-not (Test-Path -LiteralPath $InputPath)) { throw "Input not found: $InputPath" }
if (-not (Test-Path -LiteralPath $Xsl)) { throw "XSL not found: $Xsl" }
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    throw "Java not found. Install a JRE 11+."
}

function Resolve-ShapesPath {
    param([string] $Source)
    if ($Source -match '^https?://') {
        if (-not (Test-Path -LiteralPath $ShaclCacheDir)) {
            New-Item -ItemType Directory -Force -Path $ShaclCacheDir | Out-Null
        }
        $name = [System.IO.Path]::GetFileName(($Source -split '\?')[0])
        if ([string]::IsNullOrWhiteSpace($name)) { $name = "shapes.ttl" }
        $dest = Join-Path $ShaclCacheDir $name
        Write-Host "Downloading SHACL shapes → $dest"
        Invoke-WebRequest -Uri $Source -OutFile $dest
        return $dest
    }
    return $Source
}

if (-not ((Test-Path $SaxonJar) -and (Test-Path $ResolverJar) -and (Test-Path $ResolverDataJar))) {
    Write-Host "Downloading Saxon HE $SaxonVersion (+ xmlresolver)…"
    New-Item -ItemType Directory -Force -Path $LibDir | Out-Null
    $tmp = Join-Path $env:TEMP ("saxon-he-" + [guid]::NewGuid().ToString())
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    $zip = Join-Path $tmp "saxon.zip"
    Invoke-WebRequest -Uri $SaxonUrl -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    Copy-Item (Join-Path $tmp "saxon-he-$SaxonVersion.jar") $SaxonJar -Force
    Copy-Item (Join-Path $tmp "lib\xmlresolver-5.2.2.jar") $ResolverJar -Force
    Copy-Item (Join-Path $tmp "lib\xmlresolver-5.2.2-data.jar") $ResolverDataJar -Force
}

$outDir = Split-Path -Parent $OutputPath
if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
}

$cp = if ($env:SAXON_CP) { $env:SAXON_CP } else { "$SaxonJar;$ResolverJar;$ResolverDataJar" }
& java -cp $cp net.sf.saxon.Transform "-s:$InputPath" "-xsl:$Xsl" "-o:$OutputPath"
Write-Host "Wrote $OutputPath"

if (-not [string]::IsNullOrWhiteSpace($ShaclJar)) {
    if (-not (Test-Path -LiteralPath $ShaclJar)) { throw "SHACL jar not found: $ShaclJar" }
    if ([string]::IsNullOrWhiteSpace($Shapes)) { throw "Missing -Shapes" }
    $ShapesLocal = Resolve-ShapesPath -Source $Shapes
    if (-not (Test-Path -LiteralPath $ShapesLocal)) { throw "Shapes not found: $ShapesLocal" }

    if ([string]::IsNullOrWhiteSpace($Report)) {
        $stem = [System.IO.Path]::ChangeExtension($OutputPath, $null).TrimEnd('.')
        $Report = "$stem-shacl-report.html"
    }
    $reportTtl = [System.IO.Path]::ChangeExtension($Report, ".ttl")
    $reportDir = Split-Path -Parent $Report
    if ($reportDir -and -not (Test-Path -LiteralPath $reportDir)) {
        New-Item -ItemType Directory -Force -Path $reportDir | Out-Null
    }

    # Sparna exits non-zero when the report contains violations — continue so
    # optional publish still runs; fail only if no report was written.
    & java -jar $ShaclJar validate `
        --input $OutputPath `
        --shapes $ShapesLocal `
        --avoidResolvingTargets `
        --output $Report `
        --output $reportTtl
    $shaclRc = $LASTEXITCODE
    if (-not (Test-Path -LiteralPath $Report)) {
        throw "SHACL validation failed to produce a report (exit $shaclRc)"
    }
    if ($shaclRc -ne 0) {
        Write-Host "SHACL finished with exit $shaclRc (violations in report — continuing)"
    }
    $global:LASTEXITCODE = 0
    Write-Host "Wrote $Report"
    Write-Host "Wrote $reportTtl"
}

if (-not [string]::IsNullOrWhiteSpace($PublishUrl)) {
    $endpoint = $PublishUrl
    $sep = if ($endpoint.Contains('?')) { '&' } else { '?' }
    # GraphDB rdf-graphs/service needs ?default or ?graph= (bare URL → 400)
    if ($endpoint -like '*/rdf-graphs/service*') {
        if (-not [string]::IsNullOrWhiteSpace($PublishGraph)) {
            $endpoint = "$endpoint${sep}graph=$([uri]::EscapeDataString($PublishGraph))"
        } elseif ($endpoint -notmatch 'default|graph=') {
            $endpoint = "$endpoint${sep}default"
        }
    } elseif (-not [string]::IsNullOrWhiteSpace($PublishGraph) -and $endpoint -like '*/statements*') {
        $endpoint = "$endpoint${sep}context=$([uri]::EscapeDataString("<$PublishGraph>"))"
    } elseif (-not [string]::IsNullOrWhiteSpace($PublishGraph)) {
        $endpoint = "$endpoint${sep}graph=$([uri]::EscapeDataString($PublishGraph))"
    }
    $method = $PublishMethod.ToUpperInvariant()
    if ($method -notin @('PUT', 'POST')) { throw "Invalid publish method: $PublishMethod" }
    Write-Host "Publishing Turtle → $endpoint ($method)…"
    $headers = @{ 'Content-Type' = 'text/turtle; charset=utf-8' }
    if ($env:RDF_PUBLISH_USER) {
        $pair = "{0}:{1}" -f $env:RDF_PUBLISH_USER, $env:RDF_PUBLISH_PASSWORD
        $b64 = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes($pair))
        $headers['Authorization'] = "Basic $b64"
    }
    $bytes = [System.IO.File]::ReadAllBytes($OutputPath)
    try {
        $resp = Invoke-WebRequest -Uri $endpoint -Method $method -Headers $headers -Body $bytes -UseBasicParsing
    } catch {
        $status = $null
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        $codeLabel = if ($null -ne $status) { "$status" } else { '?' }
        throw "Publish failed (HTTP $codeLabel): $_"
    }
    $code = [int]$resp.StatusCode
    if ($code -lt 200 -or $code -ge 300) { throw "Publish failed (HTTP $code)" }
    Write-Host "Published OK (HTTP $code)"
}
