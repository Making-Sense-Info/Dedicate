# DDI-L to HealthDCAT-AP

Produce [HealthDCAT-AP](https://healthdataeu.pages.code.europa.eu/healthdcat-ap/) (and DCAT-AP / CSVW variables) metadata from DDI Lifecycle 3.3 XML.

The curated mapping is in [`ddi-lifecycle-dcat-ap-mapping.ttl`](../ddi-lifecycle-dcat-ap-mapping.ttl) and [`model-mapping.md`](../model-mapping.md). The XSLT below is a first executable interpretation of that mapping (it does not load the TTL at runtime).

## Prerequisite

**Java 11 or newer** on the PATH (`java -version`).

That’s the only install required for the transform. Saxon-HE (XSLT 3.0 engine) is fetched automatically the first time you run the script (needs network once).

For optional SHACL validation, also download a Sparna [shacl-play onejar](https://github.com/sparna-git/shacl-play/releases).

### macOS

```bash
brew install openjdk@26
# ensure `java` is on your PATH, then:
java -version
```

Or install a JRE from [Adoptium](https://adoptium.net/).

### Windows

Install a JDK/JRE 11+ (e.g. [Temurin](https://adoptium.net/)), open a new PowerShell, and check:

```powershell
java -version
```

## Run, validate, and publish

From this directory (`ddi-l-to-healthdcat-ap`), with the following arguments:

| Argument | Env default | Role |
| --- | --- | --- |
| `--input` / `-InputPath` | — | DDI Lifecycle 3.3 XML (required) |
| `--output` / `-OutputPath` | `out/dcat-ap.ttl` | Turtle output |
| `--shacl-jar` / `-ShaclJar` | `SHACL_JAR` | If set, run Sparna `validate` after the transform |
| `--shapes` / `-Shapes` | `SHACL_SHAPES` | Required when validating: local file/dir or `https://...` URL |
| `--report` / `-Report` | `SHACL_REPORT` or `<output-stem>-shacl-report.html` | HTML report (+ sibling `.ttl`) |
| `--publish-url` / `-PublishUrl` | `RDF_PUBLISH_URL` | If set, upload Turtle via SPARQL 1.1 Graph Store Protocol |
| `--publish-graph` / `-PublishGraph` | `RDF_PUBLISH_GRAPH` | Optional named-graph IRI (`?graph=` / `&graph=`) |
| `--publish-method` / `-PublishMethod` | `RDF_PUBLISH_METHOD` (`PUT`) | `PUT` (replace graph) or `POST` (add) |

Optional HTTP basic auth for publish: `RDF_PUBLISH_USER` / `RDF_PUBLISH_PASSWORD`.

Sparna `validate` only accepts local paths for `--shapes`. If you pass an `https://` URL, `run.sh` / `run.ps1` download it into `lib/shacl-cache/` then pass the cached file.

Validation always passes Sparna `--avoidResolvingTargets` (`-art`): that disables Sparna’s extra “data coverage” check (Warnings like « subject not validated by any shape » for blank nodes / NAL IRIs outside NodeShape targets). Real HealthDCAT property Violations are unchanged. Dedicator uses the same flag.

Sparna exits non-zero when the report contains violations. `run.sh` / `run.ps1` treat that as soft-fail (report kept, optional publish still runs) and only abort if no report file was written.

Publish sends the generated Turtle with `Content-Type: text/turtle` to a Graph Store endpoint (Apache Jena Fuseki, RDF4J / GraphDB, Virtuoso, …). Order: transform → optional SHACL → optional publish. Demo default: GraphDB/RDF4J at `http://localhost:7200`, repository `HDCAT` → `--publish-url http://localhost:7200/repositories/HDCAT/rdf-graphs/service` (same default in Dedicator / Dedissemination). No credentials = public write (no HTTP basic auth). For GraphDB’s `rdf-graphs/service`, the scripts append `?default` when no `--publish-graph` is set (required by the store).

All HealthDCAT-AP Release 8 SHACL shapes (public / restricted / non-public, ranges, vocabularies, recommended,...) are listed under [Validation of HealthDCAT-AP](https://data.health.europa.eu/healthdcat-ap/releases/release-8/#validation-of-healthdcat-ap).

By default we use the non-public profile, for another access level, use an other shape filefrom that page.

Default non-public shapes URL:

`https://data.health.europa.eu/healthdcat-ap/releases/release-8/html/shacl/HealthDCAT-AP_validator/config/rdf-validator/ehds/shapes/non-public-shapes.ttl`

### macOS / Linux

```bash
chmod +x run.sh   # once

# Transform only
./run.sh --input in/ddil-example.xml --output out/ddil-example.ttl

# Transform + SHACL (jar provided -> validation at the end, shapes via HTTPS)
./run.sh --input in/ddil-example.xml --output out/ddil-example.ttl \
  --shacl-jar /path/to/shacl-play-app-0.12.5-onejar.jar \
  --shapes https://data.health.europa.eu/healthdcat-ap/releases/release-8/html/shacl/HealthDCAT-AP_validator/config/rdf-validator/ehds/shapes/non-public-shapes.ttl \
  --report out/ddil-example-shacl-report.html

# Transform + publish to GraphDB / RDF4J (repo HDCAT on localhost:7200)
./run.sh --input in/ddil-example.xml --output out/ddil-example.ttl \
  --publish-url http://localhost:7200/repositories/HDCAT/rdf-graphs/service \
  --publish-graph http://example.org/graph/ddil-example
```

### Windows (PowerShell)

```powershell
# Transform only
.\run.ps1 -InputPath "in\ddil-example.xml" -OutputPath "out\ddil-example.ttl"

# Transform + SHACL (shapes via HTTPS)
.\run.ps1 -InputPath "in\ddil-example.xml" -OutputPath "out\ddil-example.ttl" `
  -ShaclJar "C:\path\shacl-play-app-0.12.5-onejar.jar" `
  -Shapes "https://data.health.europa.eu/healthdcat-ap/releases/release-8/html/shacl/HealthDCAT-AP_validator/config/rdf-validator/ehds/shapes/non-public-shapes.ttl" `
  -Report "out\ddil-example-shacl-report.html"

# Transform + publish to GraphDB / RDF4J (repo HDCAT on localhost:7200)
.\run.ps1 -InputPath "in\ddil-example.xml" -OutputPath "out\ddil-example.ttl" `
  -PublishUrl "http://localhost:7200/repositories/HDCAT/rdf-graphs/service" `
  -PublishGraph "http://example.org/graph/ddil-example"
```

### Validation only

Same shapes catalogue: [Validation of HealthDCAT-AP](https://data.health.europa.eu/healthdcat-ap/releases/release-8/#validation-of-healthdcat-ap).

You can use the [SHACL Play web UI](https://shacl-play.sparna.fr/play/validate).

Or the following command:

```bash
java -jar shacl-play-app-0.12.5-onejar.jar validate \
  --input path/to/output.ttl \
  --shapes path/to/shapes.ttl \
  --avoidResolvingTargets \
  --output validation-report.html \
  --output validation-report.ttl
```

## Sample input

[`in/ddil-example.xml`](./in/ddil-example.xml) is a compact DDI Lifecycle 3.3 instance built from the public [HDH synthetic SNDS](https://www.data.gouv.fr/datasets/donnees-synthetiques-de-la-base-principales-du-systeme-national-des-donnees-de-sante) on data.gouv.fr (source data Licence Ouverte 2.0, 50 fictional patients). Variable names match the published CSV headers, the DDI itself is hand-authored for Dedicate demos (not an official HDH product).

[`in/ddil-example-errors.xml`](./in/ddil-example-errors.xml) is the same skeleton with intentional HealthDCAT-AP gaps (no contact email/URL, no hdab, no theme URI, no keywords, no provenance/identifier, broken legislation/healthCategory URIs, first StudyUnit without distributions) for Dedicator validation demos.

It mirrors a multi-domain layout (one StudyUnit / Dataset per domain, several PhysicalInstances / tables under each):

- Group `snds-synth-hdh` with 3 StudyUnits: `BEN`, `DCIR`, `DECES`
- 5 PhysicalInstances: `IR_BEN_R`, `IR_IBA_R`, `ER_PHA_F`, `ER_BIO_F`, `KI_ECD_R`
- 5 LogicalProducts (one per PI) / 5 LogicalRecords -> still **one TableGroup per StudyUnit** with N Tables
- StudyUnit Citation/Coverage filled with catalogue-style DCAT fields (`Creator`/`Publisher`/`Contributor`, `dcterms:*`, Subject/Keyword, spatial, temporal)
- 24 variables (shared where the same column name appears on several tables)
- 2 code lists (`BEN_SEX_COD`, Yes/No for `PHA_DEC_TOP`) — column semantics only, not `hasCodingSystem`
- `OtherMaterialScheme` with ICD-10 / ATC / NABM (`ExternalURLReference` = Coding System NAL); StudyUnits `DCIR` and `DECES` link them via `RelatedOtherMaterialReference`

## What you get

- One `dcat:Dataset` per StudyUnit, one `dcat:Distribution` per linked PhysicalInstance
- StudyUnit `Citation` / `Coverage` -> Dataset properties (`title`, `description`, `creator`, `publisher` with Agent `cv:contactPoint` when `ContactInformation` is present, `contactPoint` with `vcard:hasEmail` / `hasURL`, `language`, `identifier`, `source`, `conformsTo`, `accessRights`, `accrualPeriodicity`, `modified`, `provenance`, `keyword`, `theme`, `spatial`, `temporal`)
- StudyUnit `UserAttributePair` (Priority B): `AttributeKey` = `extension:CustomField`, JSON `AttributeValue` (`Description` = property, `MultilingualStringValue` = values). XSL emits `dcatap:applicableLegislation` (Dataset + Distribution IRIs), `healthdcatap:healthCategory` (IRI), `healthdcatap:hdab` (`foaf:Agent` + names / optional contact), `dcat:version` (Literal), `dct:type (éditeur)` -> publisher Agent `dcterms:type` IRI. See [UAP contract](../model-mapping.md#studyunit-userattributepair-contract-colectica-customfield-json). Other UAP keys stay parked. Dataset `dct:type` is not emitted yet.
- `healthdcatap:hasVariables` -> one CSVW `TableGroup` per Dataset, with one `csvw:Table` per LogicalRecord of the StudyUnit’s PhysicalInstances
- Columns follow R8 SHACL `CSVWColumnShape` (name / title / description / datatype literals). See the [CSVW conformance note](../model-mapping.md#conformance-note-shacl-vs-prose-vs-w3c-csvw) in `model-mapping.md`
- `healthdcatap:hasCodingSystem` from StudyUnit `RelatedOtherMaterialReference` -> `OtherMaterial` (prefer `ExternalURLReference` / Coding System NAL). Variable CodeLists are not used for this. `hasCodeValues` is not emitted yet (nomenclature filters — later).
- Missing DDI fields are omitted (no hard failure)
- Optional SHACL HTML + Turtle reports when `--shacl-jar` is set
- Optional RDF Graph Store publish when `--publish-url` is set (after transform / validate)

## Layout

```text
ddi-l-to-healthdcat-ap/
  README.md
  run.sh / run.ps1
  xsl/ddi-lifecycle-to-dcat-ap.xsl   # XSLT 3.0
  in/ddil-example.xml                # sample DDI (HDH synthetic SNDS subset)
  in/ddil-example-errors.xml         # same shape with deliberate HealthDCAT gaps (Dedicator demos)
  out/                               # generated Turtle (+ optional SHACL reports)
  lib/                               # Saxon jars (auto-downloaded, gitignored)
```
