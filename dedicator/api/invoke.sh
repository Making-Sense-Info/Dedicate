#!/usr/bin/env bash
# Thin job runner for Dedicator API: Saxon transform + optional Sparna validate + optional RDF publish.
# Args: --input --output [--xsl] [--shacl-jar] [--shapes] [--report]
#       [--publish-url <url>] [--publish-graph <iri>] [--publish-method PUT|POST]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
PIPELINE="${ROOT}/ddi-l-to-healthdcat-ap"
LIB_DIR="${PIPELINE}/lib"
SHACL_CACHE_DIR="${LIB_DIR}/shacl-cache"
SAXON_VERSION="12.5"
SAXON_JAR="${LIB_DIR}/saxon-he-${SAXON_VERSION}.jar"
RESOLVER_JAR="${LIB_DIR}/xmlresolver-5.2.2.jar"
RESOLVER_DATA_JAR="${LIB_DIR}/xmlresolver-5.2.2-data.jar"
SAXON_URL="${SAXON_URL:-https://github.com/Saxonica/Saxon-HE/releases/download/SaxonHE12-5/SaxonHE12-5J.zip}"
DEFAULT_XSL="${PIPELINE}/xsl/ddi-lifecycle-to-dcat-ap.xsl"
DEFAULT_SHAPES_URL="https://data.health.europa.eu/healthdcat-ap/releases/release-8/html/shacl/HealthDCAT-AP_validator/config/rdf-validator/ehds/shapes/non-public-shapes.ttl"

INPUT=""
OUT=""
XSL="${DEFAULT_XSL}"
SHACL_JAR="${SHACL_JAR:-}"
SHAPES="${SHACL_SHAPES:-${DEFAULT_SHAPES_URL}}"
REPORT=""
PUBLISH_URL="${RDF_PUBLISH_URL:-}"
PUBLISH_GRAPH="${RDF_PUBLISH_GRAPH:-}"
PUBLISH_METHOD="${RDF_PUBLISH_METHOD:-PUT}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --input) INPUT="$2"; shift 2 ;;
    --output) OUT="$2"; shift 2 ;;
    --xsl) XSL="$2"; shift 2 ;;
    --shacl-jar) SHACL_JAR="$2"; shift 2 ;;
    --shapes) SHAPES="$2"; shift 2 ;;
    --report) REPORT="$2"; shift 2 ;;
    --publish-url) PUBLISH_URL="$2"; shift 2 ;;
    --publish-graph) PUBLISH_GRAPH="$2"; shift 2 ;;
    --publish-method) PUBLISH_METHOD="$2"; shift 2 ;;
    *) echo "Unknown arg: $1" >&2; exit 2 ;;
  esac
done

[[ -n "$INPUT" && -f "$INPUT" ]] || { echo "Missing --input" >&2; exit 2; }
[[ -n "$OUT" ]] || { echo "Missing --output" >&2; exit 2; }
[[ -f "$XSL" ]] || { echo "XSL not found: $XSL" >&2; exit 2; }

ensure_saxon() {
  if [[ -f "$SAXON_JAR" && -f "$RESOLVER_JAR" && -f "$RESOLVER_DATA_JAR" ]]; then
    return 0
  fi
  mkdir -p "$LIB_DIR"
  local tmp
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

resolve_shapes() {
  local src="$1"
  if [[ "$src" =~ ^https?:// ]]; then
    mkdir -p "$SHACL_CACHE_DIR"
    local name dest
    name="$(basename "${src%%\?*}")"
    [[ -n "$name" && "$name" != "/" ]] || name="shapes.ttl"
    dest="${SHACL_CACHE_DIR}/${name}"
    curl -fsSL -A "Dedicator" -o "$dest" "$src"
    printf '%s' "$dest"
  else
    printf '%s' "$src"
  fi
}

command -v java >/dev/null 2>&1 || { echo "java required" >&2; exit 1; }
ensure_saxon

mkdir -p "$(dirname "$OUT")"
CP="${SAXON_JAR}:${RESOLVER_JAR}:${RESOLVER_DATA_JAR}"
java -cp "$CP" net.sf.saxon.Transform -s:"$INPUT" -xsl:"$XSL" -o:"$OUT"
echo "Wrote $OUT"

if [[ -n "$SHACL_JAR" ]]; then
  [[ -f "$SHACL_JAR" ]] || { echo "SHACL jar not found: $SHACL_JAR" >&2; exit 1; }
  [[ -n "$SHAPES" ]] || { echo "Missing --shapes" >&2; exit 1; }
  SHAPES_LOCAL="$(resolve_shapes "$SHAPES")"
  [[ -e "$SHAPES_LOCAL" ]] || { echo "Shapes not found: $SHAPES_LOCAL" >&2; exit 1; }
  if [[ -z "$REPORT" ]]; then
    REPORT="${OUT%.*}-shacl-report.html"
  fi
  report_ttl="${REPORT%.*}.ttl"
  mkdir -p "$(dirname "$REPORT")"
  # Sparna exits non-zero when the report contains violations — that is not a
  # pipeline failure; keep going (publish / API) as long as a report was written.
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
  urlencode() {
    if command -v python3 >/dev/null 2>&1; then
      python3 -c 'import urllib.parse,sys; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"
    else
      printf '%s' "$1" | sed 's|:|%3A|g; s|/|%2F|g; s|#|%23|g; s|?|%3F|g; s|&|%26|g; s| |%20|g'
    fi
  }
  # GraphDB rdf-graphs/service needs ?default (or ?graph=) — bare URL → 400
  endpoint="$PUBLISH_URL"
  if [[ "$endpoint" == *\?* ]]; then sep='&'; else sep='?'; fi
  if [[ "$endpoint" == *"/rdf-graphs/service"* ]]; then
    if [[ -n "$PUBLISH_GRAPH" ]]; then
      endpoint="${endpoint}${sep}graph=$(urlencode "$PUBLISH_GRAPH")"
    elif [[ "$endpoint" != *"default"* && "$endpoint" != *"graph="* ]]; then
      endpoint="${endpoint}${sep}default"
    fi
  elif [[ -n "$PUBLISH_GRAPH" && "$endpoint" == *"/statements"* ]]; then
    endpoint="${endpoint}${sep}context=$(urlencode "<${PUBLISH_GRAPH}>")"
  elif [[ -n "$PUBLISH_GRAPH" ]]; then
    endpoint="${endpoint}${sep}graph=$(urlencode "$PUBLISH_GRAPH")"
  fi
  method="$(printf '%s' "$PUBLISH_METHOD" | tr '[:lower:]' '[:upper:]')"
  case "$method" in PUT|POST) ;; *) echo "Invalid publish method: $PUBLISH_METHOD" >&2; exit 1 ;; esac
  command -v curl >/dev/null 2>&1 || { echo "curl required to publish" >&2; exit 1; }
  echo "Publishing Turtle → ${endpoint} (${method})…" >&2
  body_file="$(mktemp)"
  curl_args=(-sS -o "$body_file" -w '%{http_code}' -X "$method"
    -H 'Content-Type: text/turtle; charset=utf-8'
    --data-binary @"$OUT")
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
fi
