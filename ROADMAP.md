# Dedicate roadmap

## Done

- [x] Map from DDI-L to main DCAT classes and DCAT-AP mandatory and recommended properties
- [x] Implementation of step 1 (XSL) - first pass in [`ddi-l-to-healthdcat-ap/`](./ddi-l-to-healthdcat-ap/) (graceful on incomplete DDI; not generative from SSSOM yet)
- [x] StudyUnit Citation/Coverage catalogue DCAT enrichment -> Dataset (creator, publisher, contactPoint, language, identifier, dcterms passthrough, Subject->theme, Keyword, spatial, temporal)
- [x] One `hasVariables` / TableGroup per Dataset (aggregate LogicalRecords of all PIs; not one TG per LogicalProduct)
- [x] Mapping extension for variables (DDI Variable / LogicalRecord -> HealthDCAT-AP `hasVariables` + CSVW) in [`ddi-lifecycle-dcat-ap-mapping.ttl`](./ddi-lifecycle-dcat-ap-mapping.ttl)
- [x] XSL implementation of the `variables` mapping set in [`ddi-l-to-healthdcat-ap/`](./ddi-l-to-healthdcat-ap/)
- [x] `hasCodingSystem` from StudyUnit `RelatedOtherMaterialReference` → `OtherMaterial` (Coding System NAL via `ExternalURLReference`; [HealthDCAT-AP #66](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/66)) — not Variable CodeLists
- [ ] `hasCodeValues` (nomenclature filters as Literals) — deferred until DDI content is available
- [x] Refine SHACL validation commands (`run.sh` / `run.ps1`) with `--avoidResolvingTargets` support (Dedicator uses this option by default) to reduce report noise when the rules do not cover some triples.
- [x] Soft-fail Sparna non-zero exit on SHACL violations in `run.sh` / `run.ps1` / Dedicator `invoke.*` + API (keep Turtle / report / optional publish)
- [x] Optional RDF publish (SPARQL 1.1 Graph Store Protocol) after transform in `run.sh` / `run.ps1` / Dedicator (`--publish-url`, optional `--publish-graph`)
- [x] Dedissemination: browse HealthDCAT-AP datasets from a triple store (paginated list + detail, i18n, theme)

## Spec tracker (HealthDCAT-AP upstream)

Open work items we care about: [healthdataeu/healthdcat-ap work items](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items?state=opened).

These do not block Dedicate implementation by themselves (wait for clarifications / future releases), but they explain several SHACL / modelling choices.

As R8 spec uses CSVW, we prefer full W3C CSVW conformance rather than a silent HealthDCAT-only dialect (tracked in [#64](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/64)). Detail issues below feed that decision.

| Topic | Upstream | Impact on Dedicate |
| --- | --- | --- |
| Full CSVW conformance | [#64](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/64) open | Product decision: full W3C CSVW vs documented HealthDCAT subset, wait before inventing structure |
| CSVW Table -> column vs `tableSchema` | [#55](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/55) open | Keep current flatten until clarified, do not invent `tableSchema` yet |
| CSVW Column datatype form | [#61](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/61) open | Done in Dedicate (#7): emit CSVW name literals, revisit if R8 changes |
| SHACL `dcat:distribution` message (minCount + node merged) | [#65](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/65) closed | Explains misleading "missing distribution" when `Distribution_Shape` fails → close Dedicate #10 |
| Distribution <-> Table link | [#62](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/62) open | No RDF link to emit until the profile adds one |
| Property table labels vs RDF IRIs | [#63](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/63) closed | Doc-only; predicates already use RDF names |
| `csvw:url` / `propertyUrl` range | [#56](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/56) open | Watch, we rarely emit these today |
| Column.name cardinality changelog | [#57](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/57) closed | We already emit `csvw:name` on Columns |
| Column value ranges / coding per variable | [#4](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/4) open | Future; Dataset coding = OtherMaterial → `hasCodingSystem` (#66 closed); per-column ranges still open |
| Coding system purpose / CSVW alignment | [#66](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/66) closed | Done for Dedicate: nomenclatures via OtherMaterial; `hasCodeValues` = filters later (retitle Dedicate #12) |
| Mandatory `csvw:name` on Table | [#31](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/31) closed | We emit Table `dct:title` today; watch if shapes tighten |
| Distribution usage (public / HDAB) | [#58](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/58) open | Context for accessURL policy later |
| Dataset-type vocabulary fit for health | [#41](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/41) open | Blocks Dedicate #14 Dataset `dct:type` until catalogue has usable URIs |
| Publisher-type CV gaps | [#44](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/44) closed | Publisher `dct:type (éditeur)` already mapped; watch vocabulary evolution |
| Misleading `dct:provenance` SHACL message | [#67](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/67) closed | Same class of issue as #65; Dedicate #13 already emits ProvenanceStatement |

## SHACL violations (HealthDCAT-AP validation)

Source: open Dedicate issues labelled [`SHACL violation`](https://github.com/Making-Sense-Info/Dedicate/issues?q=is%3Aissue+is%3Aopen+label%3A%22SHACL+violation%22).
For each item: update [`model-mapping.md`](./model-mapping.md) + [`ddi-lifecycle-dcat-ap-mapping.ttl`](./ddi-lifecycle-dcat-ap-mapping.ttl) + [`ddi-l-to-healthdcat-ap/xsl/ddi-lifecycle-to-dcat-ap.xsl`](./ddi-l-to-healthdcat-ap/xsl/ddi-lifecycle-to-dcat-ap.xsl), then re-validate Turtle.

### Priority A - fix now (DDI already enough / XSL-only)

- [x] [#7 Column datatype](https://github.com/Making-Sense-Info/Dedicate/issues/7) - SHACL wants `csvw:datatype` literal (`"string"`, `"integer"`, …), not `xsd:decimal`  
  Ref upstream: [#61](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/61)  
  Done: XSL map + representation fallbacks -> CSVW names, model-mapping + SSSOM updated

- [x] [#9 Column description](https://github.com/Making-Sense-Info/Dedicate/issues/9) - every Column ≥1 `dct:description`  
  Done: Description -> else Label -> else VariableName, model-mapping + SSSOM updated

- [x] [#8 CSVWColumnShape](https://github.com/Making-Sense-Info/Dedicate/issues/8)
  Done: Column SHACL checklist in model-mapping, XSL hardens name/title/datatype fallbacks for incomplete DDI

- [x] [#12 `hasCodeValues` Literal](https://github.com/Making-Sense-Info/Dedicate/issues/12) — **retitle / reopen as backlog** or close + open new issue: SHACL Literal requirement is understood; we no longer dump CodeList values. Remaining work = nomenclature filters under `hasCodingSystem` (upstream [#66](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/66) closed)

- [x] [#10 Distribution on Dataset](https://github.com/Making-Sense-Info/Dedicate/issues/10) — **close on GitHub** (XSL OK; upstream [#65](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/65) closed clarifies misleading Sparna message)

### Priority B - catalogue enrichment in DDI (StudyUnit `UserAttributePair`)

Reference DDI input [`in/ddil-example.xml`](./ddi-l-to-healthdcat-ap/in/ddil-example.xml) carries Priority B catalogue fields as StudyUnit `UserAttributePair` with Colectica `extension:CustomField` JSON (`Description` = property name, `MultilingualStringValue` = values). Same shape as Mekong parking / `SNDS-TS.xml`. Full contract: [model-mapping.md — UAP contract](./model-mapping.md#studyunit-userattributepair-contract-colectica-customfield-json).

Property keys in `Description`: `dcatap:applicableLegislation`, `healthdcatap:healthCategory`, `healthdcatap:hdab`, `dct:type (éditeur)`, `dcat:temporalResolution`, `dpv:hasLegalBasis`, `dpv:hasPurpose`, `dpv:hasPersonalData`, `healthdcatap:populationCoverage`, `healthdcatap:numberOfUniqueIndividuals`, `healthdcatap:numberOfRecords`, `dqv:hasQualityAnnotation`, `dcat:version`. (`hasCodingSystem` is not a UAP — use `OtherMaterial` + `RelatedOtherMaterialReference`.)

- [x] [#11 `dcatap:applicableLegislation`](https://github.com/Making-Sense-Info/Dedicate/issues/11) - UAP -> Dataset + Distribution IRIs (multi-ELI extract); model-mapping + SSSOM + XSL
- [x] [#13 `dct:provenance`](https://github.com/Making-Sense-Info/Dedicate/issues/13) - `Citation/dcterms:provenance` -> `dct:ProvenanceStatement` blank + `rdfs:label`@lang (not Literal); sample + model-mapping + SSSOM + XSL
- [ ] [#14 `dct:type` on Dataset](https://github.com/Making-Sense-Info/Dedicate/issues/14) - still open: needs dataset-type URI in DDI + upstream [#41](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/41). Publisher `dct:type (éditeur)` is done (Agent `dcterms:type`) — comment that on the issue, do not close until Dataset type ships
- [x] [#15 `healthdcatap:healthCategory`](https://github.com/Making-Sense-Info/Dedicate/issues/15) - UAP -> healthCategory IRI; model-mapping + SSSOM + XSL
- [x] [#16 `healthdcatap:hdab`](https://github.com/Making-Sense-Info/Dedicate/issues/16) - UAP -> `foaf:Agent` + `foaf:name`@lang + optional `hdab:mail|url` → `cv:contactPoint`; model-mapping + SSSOM + XSL
- [x] [#17 `vcard:hasEmail` / `hasURL`](https://github.com/Making-Sense-Info/Dedicate/issues/17) - `ContactInformation` Email/URL -> `vcard:hasEmail` / `hasURL` IRIs on Dataset `dcat:contactPoint`; sample + model-mapping + SSSOM + XSL (Contributor email-shaped name fallback)
- [x] [#18 publisher `HealthPublisherAgent_Shape`](https://github.com/Making-Sense-Info/Dedicate/issues/18) - Publisher `ContactInformation` -> Agent `cv:contactPoint` / `cv:ContactPoint` (`cv:email` Literal, `cv:contactPage` IRI); sample under Publisher; model-mapping + SSSOM + XSL. Publisher-type via UAP `dct:type (éditeur)` -> Agent `dcterms:type` (#14). Optional `dct:description` / upstream [#44](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/44) still open

## Other backlog

- [x] `dcat:version` from StudyUnit UAP CustomField → Dataset Literal
- [x] `dct:type (éditeur)` from StudyUnit UAP → publisher Agent `dcterms:type` IRI
- [ ] Add mapping for selected DCAT-AP optional properties still parked (Dataset `dct:type`, temporalResolution, dpv:*, counts, …)
- [ ] Implementation of step 2
- [ ] Extension of the mapping to HealthDCAT-AP (remaining properties beyond SHACL blockers)
- [ ] After [#64](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/64) / related clarity: optional `tableSchema` (#55), Distribution <-> Table link (#62), Table `csvw:name` (#31), per-column value ranges (#4)

## Ideas

- Use [SSSOM](https://mapping-commons.github.io/sssom/dev/) to express the mappings
- Generate the XSL (or other runtime) from a richer executable SSSOM (today the TTL is curated spec; XSL is hand-written)

## Questions

- How to link DDI Lifecycle concepts to CSVW `propertyURL`? -> see SSSOM `variables/conceptreference-to-propertyurl` (still low confidence / TODO); related upstream [#56](https://code.europa.eu/healthdataeu/healthdcat-ap/-/work_items/56)
- Priority B remaining UAP keys (temporalResolution, dpv:*, populationCoverage, counts, qualityAnnotation) + Dataset `dct:type`: confirm SHACL ranges / catalogue URIs before emit
- `hasCodeValues` as nomenclature filters (which codes/branches a Dataset covers under a `hasCodingSystem`): needs DDI content; Variable CodeLists stay CSVW-only for now (#66 / #4)
