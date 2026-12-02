#!/usr/bin/env bash
# Run DDI Lifecycle → HealthDCAT-AP Turtle (XSLT 3.0 via Saxon-HE).
# Optionally validate the Turtle with Sparna shacl-play when --shacl-jar is set.
# Optionally publish the Turtle to an RDF triple store (SPARQL 1.1 Graph Store Protocol)
# when --publish-url is set.
#
# Usage:
#   ./run.sh --input <ddi.xml> [--output <out.ttl>] \
#            [--shacl-jar <shacl-play-app-*-onejar.jar>] \
#            [--shapes <shapes.ttl|dir|https://…>] [--report <report.html>] \
#            [--publish-url http://localhost:7200/repositories/HDCAT/rdf-graphs/service] \
#            [--publish-graph <graph-iri>] [--publish-method PUT|POST]
#
# Backward-compatible positional form:
#   ./run.sh <ddi.xml> [out.ttl]
#
# Env (optional defaults):
#   SHACL_JAR, SHACL_SHAPES, SHACL_REPORT, SAXON_URL, SAXON_CP,
#   RDF_PUBLISH_URL, RDF_PUBLISH_GRAPH, RDF_PUBLISH_METHOD,
#   RDF_PUBLISH_USER, RDF_PUBLISH_PASSWORD
#
# Note: Sparna shacl-play only accepts local paths for --shapes. HTTPS URLs are
# downloaded/cached under lib/shacl-cache/ before validation.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
XSL="${SCRIPT_DIR}/xsl/ddi-lifecycle-to-dcat-ap.xsl"
LIB_DIR="${SCRIPT_DIR}/lib"
SHACL_CACHE_DIR="${LIB_DIR}/shacl-cache"
SAXON_VERSION="12.5"
SAXON_JAR="${LIB_DIR}/saxon-he-${SAXON_VERSION}.jar"
RESOLVER_JAR="${LIB_DIR}/xmlresolver-5.2.2.jar"
RESOLVER_DATA_JAR="${LIB_DIR}/xmlresolver-5.2.2-data.jar"
SAXON_URL="${SAXON_URL:-https://github.com/Saxonica/Saxon-HE/releases/download/SaxonHE12-5/SaxonHE12-5J.zip}"
# Default: R8 non-public shapes. Full catalogue:
# https://data.health.europa.eu/healthdcat-ap/releases/release-8/#validation-of-healthdcat-ap
DEFAULT_SHAPES_URL="https://data.health.europa.eu/healthdcat-ap/releases/release-8/html/shacl/HealthDCAT-AP_validator/config/rdf-validator/ehds/shapes/non-public-shapes.ttl"

INPUT=""
OUT=""
SHACL_JAR="${SHACL_JAR:-}"
SHAPES="${SHACL_SHAPES:-}"
REPORT="${SHACL_REPORT:-}"
PUBLISH_URL="${RDF_PUBLISH_URL:-}"
PUBLISH_GRAPH="${RDF_PUBLISH_GRAPH:-}"
PUBLISH_METHOD="${RDF_PUBLISH_METHOD:-PUT}"

usage() {
  cat >&2 <<EOF
Usage:
  ./run.sh --input <ddi.xml> [--output <out.ttl>] \\
           [--shacl-jar <shacl-play-app-*-onejar.jar>] \\
           [--shapes <shapes.ttl|dir|https://…>] [--report <report.html>] \\
           [--publish-url <graph-store-url>] [--publish-graph <graph-iri>] \\
           [--publish-method PUT|POST]

  ./run.sh <ddi.xml> [out.ttl]

When --shacl-jar (or SHACL_JAR) is set, validation runs after Turtle generation.
--shapes (or SHACL_SHAPES) is then required (local path or https URL).
Default report: <output-stem>-shacl-report.html

When --publish-url (or RDF_PUBLISH_URL) is set, the Turtle is uploaded after
transform (+ optional validate) via SPARQL 1.1 Graph Store Protocol
(Content-Type: text/turtle). Optional --publish-graph appends ?graph=…
Default method: PUT (replace graph). Auth: RDF_PUBLISH_USER / RDF_PUBLISH_PASSWORD.
Demo default Graph Store (GraphDB / RDF4J):
  http://localhost:7200/repositories/HDCAT/rdf-graphs/service

Default shapes (R8 non-public):
  ${DEFAULT_SHAPES_URL}
All profiles: https://data.health.europa.eu/healthdcat-ap/releases/release-8/#validation-of-healthdcat-ap
EOF
}

urlencode() {
  if command -v python3 >/dev/null 2>&1; then
    python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"
  elif command -v python >/dev/null 2>&1; then
    python -c 'import urllib,sys; print(urllib.quote(sys.argv[1], safe=""))' "$1" 2>/dev/null \
      || python -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"
  else
    # Minimal fallback (IRI-safe enough for typical graph URIs)
    printf '%s' "$1" | sed 's|:|%3A|g; s|/|%2F|g; s|#|%23|g; s|?|%3F|g; s|&|%26|g; s| |%20|g'
  fi
}

build_publish_endpoint() {
  # GraphDB / RDF4J:
  #   …/rdf-graphs/service  → needs ?default or ?graph=<iri>
  #   …/statements          → optional ?context=<iri> (angle-bracketed)
  local base="$1" graph="$2" sep enc
  if [[ "$base" == *\?* ]]; then sep='&'; else sep='?'; fi

  if [[ "$base" == *"/rdf-graphs/service"* ]]; then
    if [[ -n "$graph" ]]; then
      enc="$(urlencode "$graph")"
      printf '%s%sgraph=%s' "$base" "$sep" "$enc"
    elif [[ "$base" != *"default"* && "$base" != *"graph="* ]]; then
      printf '%s%sdefault' "$base" "$sep"
    else
      printf '%s' "$base"
    fi
    return
  fi

  if [[ -n "$graph" && "$base" == *"/statements"* ]]; then
    enc="$(urlencode "<${graph}>")"
    printf '%s%scontext=%s' "$base" "$sep" "$enc"
    return
  fi

  if [[ -n "$graph" ]]; then
    enc="$(urlencode "$graph")"
    printf '%s%sgraph=%s' "$base" "$sep" "$enc"
    return
  fi
  printf '%s' "$base"
}

publish_turtle() {
  local ttl="$1" endpoint method
  endpoint="$(build_publish_endpoint "$PUBLISH_URL" "$PUBLISH_GRAPH")"
  method="$(printf '%s' "$PUBLISH_METHOD" | tr '[:lower:]' '[:upper:]')"
  case "$method" in
    PUT|POST) ;;
    *)
      echo "Invalid --publish-method / RDF_PUBLISH_METHOD: $PUBLISH_METHOD (use PUT or POST)" >&2
      exit 1
      ;;
  esac
  if ! command -v curl >/dev/null 2>&1; then
    echo "curl is required to publish Turtle to an RDF store." >&2
    exit 1
  fi
  echo "Publishing Turtle → ${endpoint} (${method})…" >&2
  local body_file http body curl_args
  body_file="$(mktemp)"
  curl_args=(-sS -o "$body_file" -w '%{http_code}' -X "$method"
    -H 'Content-Type: text/turtle; charset=utf-8'
    --data-binary @"$ttl")
  # Auth only when credentials are set; public repos need no -u
  if [[ -n "${RDF_PUBLISH_USER:-}" ]]; then
    curl_args+=(-u "${RDF_PUBLISH_USER}:${RDF_PUBLISH_PASSWORD:-}")
  fi
  curl_args+=("$endpoint")
  http="$(curl "${curl_args[@]}" || true)"
  body="$(cat "$body_file" 2>/dev/null || true)"
  rm -f "$body_file"
  if [[ ! "$http" =~ ^2[0-9][0-9]$ ]]; then
    echo "Publish failed (HTTP ${http:-?})." >&2
    [[ -n "$body" ]] && echo "$body" >&2
    exit 1
  fi
  echo "Published OK (HTTP $http)"
}

# Resolve --shapes: local path as-is; https://… → cached file under lib/shacl-cache/
resolve_shapes() {
  local src="$1"
  if [[ "$src" =~ ^https?:// ]]; then
    if ! command -v curl >/dev/null 2>&1; then
      echo "curl is required to download SHACL shapes from URL." >&2
      exit 1
    fi
    mkdir -p "$SHACL_CACHE_DIR"
    local name
    name="$(basename "${src%%\?*}")"
    [[ -n "$name" && "$name" != "/" ]] || name="shapes.ttl"
    local dest="${SHACL_CACHE_DIR}/${name}"
    echo "Downloading SHACL shapes → ${dest}" >&2
    if ! curl -fsSL -A "Dedicate-run.sh" -o "$dest" "$src"; then
      echo "Failed to download SHACL shapes from: $src" >&2
      rm -f "$dest"
      exit 1
    fi
    printf '%s' "$dest"
  else
    printf '%s' "$src"
  fi
}

# Named args, or positional input [output]
while [[ $# -gt 0 ]]; do
  case "$1" in
    -i|--input)
      INPUT="${2:-}"; shift 2 ;;
    -o|--output)
      OUT="${2:-}"; shift 2 ;;
    --shacl-jar)
      SHACL_JAR="${2:-}"; shift 2 ;;
    -s|--shapes)
      SHAPES="${2:-}"; shift 2 ;;
    -r|--report)
      REPORT="${2:-}"; shift 2 ;;
    --publish-url)
      PUBLISH_URL="${2:-}"; shift 2 ;;
    --publish-graph)
      PUBLISH_GRAPH="${2:-}"; shift 2 ;;
    --publish-method)
      PUBLISH_METHOD="${2:-}"; shift 2 ;;
    -h|--help)
      usage; exit 0 ;;
    --)
      shift; break ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1 ;;
    *)
      if [[ -z "$INPUT" ]]; then
        INPUT="$1"
      elif [[ -z "$OUT" ]]; then
        OUT="$1"
      else
        echo "Unexpected argument: $1" >&2
        usage
        exit 1
      fi
      shift ;;
  esac
done

if [[ -z "$INPUT" ]]; then
  usage
  exit 1
fi

OUT="${OUT:-${SCRIPT_DIR}/out/dcat-ap.ttl}"

if [[ ! -f "$INPUT" ]]; then
  echo "Input not found: $INPUT" >&2
  exit 1
fi

if ! command -v java >/dev/null 2>&1; then
  echo "Java not found. Install a JRE 11+ to run Saxon-HE." >&2
  exit 1
fi

ensure_saxon() {
  if [[ -f "$SAXON_JAR" && -f "$RESOLVER_JAR" && -f "$RESOLVER_DATA_JAR" ]]; then
    return 0
  fi
  echo "Downloading Saxon HE ${SAXON_VERSION} (+ xmlresolver)…" >&2
  mkdir -p "$LIB_DIR"
  tmp="$(mktemp -d)"
  curl -fsSL -o "$tmp/saxon.zip" "$SAXON_URL"
  unzip -qo "$tmp/saxon.zip" \
    "saxon-he-${SAXON_VERSION}.jar" \
    "lib/xmlresolver-5.2.2.jar" \
    "lib/xmlresolver-5.2.2-data.jar" \
    -d "$tmp"
  mv "$tmp/saxon-he-${SAXON_VERSION}.jar" "$LIB_DIR/"
  mv "$tmp/lib/xmlresolver-5.2.2.jar" "$LIB_DIR/"
  mv "$tmp/lib/xmlresolver-5.2.2-data.jar" "$LIB_DIR/"
  rm -rf "$tmp"
}

ensure_saxon

CP="${SAXON_CP:-${SAXON_JAR}:${RESOLVER_JAR}:${RESOLVER_DATA_JAR}}"

mkdir -p "$(dirname "$OUT")"
java -cp "$CP" net.sf.saxon.Transform -s:"$INPUT" -xsl:"$XSL" -o:"$OUT"
echo "Wrote $OUT"

if [[ -n "$SHACL_JAR" ]]; then
  if [[ ! -f "$SHACL_JAR" ]]; then
    echo "SHACL jar not found: $SHACL_JAR" >&2
    exit 1
  fi
  if [[ -z "$SHAPES" ]]; then
    echo "Validation requested but --shapes / SHACL_SHAPES is missing." >&2
    echo "Tip: use the R8 non-public URL, e.g. --shapes ${DEFAULT_SHAPES_URL}" >&2
    exit 1
  fi
  SHAPES_LOCAL="$(resolve_shapes "$SHAPES")"
  if [[ ! -e "$SHAPES_LOCAL" ]]; then
    echo "SHACL shapes not found: $SHAPES_LOCAL" >&2
    exit 1
  fi

  if [[ -z "$REPORT" ]]; then
    stem="${OUT%.*}"
    REPORT="${stem}-shacl-report.html"
  fi
  report_ttl="${REPORT%.*}.ttl"
  mkdir -p "$(dirname "$REPORT")"

  echo "Validating with $(basename "$SHACL_JAR")…" >&2
  # Sparna exits non-zero when the report contains violations — continue so
  # optional publish still runs; fail only if no report was written.
  set +e
  java -jar "$SHACL_JAR" validate \
    --input "$OUT" \
    --shapes "$SHAPES_LOCAL" \
    --avoidResolvingTargets \
    --output "$REPORT" \
    --output "$report_ttl"
  shacl_rc=$?
  set -e
  if [[ ! -f "$REPORT" ]]; then
    echo "SHACL validation failed to produce a report (exit ${shacl_rc})" >&2
    exit 1
  fi
  if [[ "$shacl_rc" -ne 0 ]]; then
    echo "SHACL finished with exit ${shacl_rc} (violations in report — continuing)" >&2
  fi
  echo "Wrote $REPORT"
  echo "Wrote $report_ttl"
fi

if [[ -n "$PUBLISH_URL" ]]; then
  publish_turtle "$OUT"
fi
