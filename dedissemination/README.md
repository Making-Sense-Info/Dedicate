# Dedissemination

Browse **HealthDCAT-AP** datasets stored in an RDF triple store. Companion UI to [Dedicator](../dedicator/README.md) (publish) and the [DDI → HealthDCAT-AP pipeline](../ddi-l-to-healthdcat-ap/README.md).

## Features

- Home: paginated list of `dcat:Dataset` (search by title / identifier / IRI)
- Dataset detail: core DCAT / HealthDCAT properties, distributions, CSVW tables & columns (`healthdcatap:hasVariables`)
- EN / FR, light / dark theme (top-right)
- Making Sense footer (same pattern as Dedicator)

## Configure the triple store

Copy `.env.example` → `.env` (defaults: `http://localhost:7200` + repository `HDCAT`):

```bash
cp .env.example .env
```

| Variable | Role |
| --- | --- |
| `TRIPLE_STORE_URL` | Base URL of the store (default `http://localhost:7200`) |
| `TRIPLE_STORE_REPOSITORY` | Repository / dataset name (default `HDCAT`) |
| `TRIPLE_STORE_KIND` | `rdf4j` (default, GraphDB / RDF4J) or `fuseki` |
| `SPARQL_ENDPOINT` | Optional full SPARQL URL (overrides URL + repository) |
| `VITE_PAGE_SIZE` | Page size on the home list (default `12`) |
| `VITE_APP_PORT` | Dev server port (default `5174`) |

Resolved SPARQL endpoints:

- **rdf4j / GraphDB**: `{TRIPLE_STORE_URL}/repositories/{TRIPLE_STORE_REPOSITORY}`
- **fuseki**: `{TRIPLE_STORE_URL}/{TRIPLE_STORE_REPOSITORY}/sparql`

In `yarn dev` / `yarn preview`, the browser calls `/sparql`; Vite proxies to that endpoint (avoids CORS).

## Run

Alone:

```bash
cd dedissemination
yarn
./scripts/dev.sh          # or: yarn dev
```

```powershell
cd dedissemination
yarn
.\scripts\dev.ps1
```

Open http://localhost:5174 (Dedicator stays on http://localhost:5173).

Both demos (Dedicator + Dedissemination) from the repository root:

```bash
./scripts/dev-demos.sh
```

```powershell
.\scripts\dev-demos.ps1
```

```bash
yarn build
yarn preview
```

## Stack

- React 19 + Vite 8 + React Router
- SPARQL 1.1 Select (JSON results) against the configured store

## Typical flow with Dedicate

1. Transform (+ optional SHACL) with `ddi-l-to-healthdcat-ap/run.sh`
2. Publish Turtle with `--publish-url` / Dedicator
3. Point Dedissemination `.env` at the same repository and browse
