# Bundled annotation vocabularies

The catalogs are pinned reference data, available offline. They are **not imported wholesale** as modeling templates.

## Editorial selection

`annotation-vocabulary-presets.ts` is the deliberate selection policy:

- **TEI P5 4.12.0:** **77 of 588 elements are offered as content annotations or zero-width positions**, plus `sent` and `received` adapted from `correspAction/@type`, with **0–3 useful editorial fields per element**. `standoff-tei.ts` is the explicit selection, category and short multilingual description policy. XML/schema machinery, document metadata, contextual entity records and media resources are excluded; raw pinned catalogs remain available for review. Most elements have no added fields. Global XML identity, rendering machinery, provenance, pointer lists and taxonomy fields are not added by default. Entity mentions such as `persName` and `placeName` have no properties: links belong in relationship rules. Examples: `cell` gets `cols`/`rows`, `add` gets `place`, `gap` gets `reason`/`unit`/`quantity`. Unknown elements default to no properties.
- **ATAG:** adapted from the actual [Hildegard guidelines](https://github.com/THM-Graphs/atag-editor/blob/ab1a3775a91d6188831514f1c00020271c4c1d40/guidelines.hildegard.json), with MISO-style structural templates. Most entries have no fields; none have more than two. `emphasised.subType`, `nonLinear.subType`, `correction.subType` and `sic.subType` retain their documented choices as editable value rules. Layout flags, generic descriptions, duplicate references and redundant selected-text fields are omitted. `originalText` remains only where it records an earlier/deleted reading. This is a NORI adaptation, not an official universal ATAG tagset.
- **CIDOC CRM 7.1.3:** eight readable annotation types: `person`, `place`, `group`, `event`, `object`, `document`, `material`, `language`. No ontology properties are added automatically. Original class IDs are retained only in source metadata. Graph relationships remain modeled separately.

Fields already shared on the current annotation node are inherited rather than duplicated. Source ID, version, term and URL are retained when a template is added. Existing project definitions are never rewritten by catalog changes.

The correspondence category groups `opener`, `closer`, `postscript`, `address`, `addrLine`, `salute`, `signed` and `dateline` with the `sent` and `received` action types. Only these two action types each have one optional RAMEN `Date` property (`date`), matching the example project. Source terms retain the original `correspAction` type selection. This is an adaptation of [correspAction](https://www.tei-c.org/release/doc/tei-p5-doc/en/html/ref-correspAction.html), not an import of the TEI header structure. Relationship rules remain dependent on the project's actual modeled relationships.

`g` is a standard TEI character/glyph annotation, offered under writing/layout with an optional `ref` to its description. `writingSession` is not a TEI element; ABBW’s `div-writingSession` remains a project-specific type and is not offered by default.

An ABBW review compared `projects/abbw/miso/guidelines.json` and `projects/abbw/shoyu/config/annotations.config.json` in RAMEN-Projects. Uncertain-date fields (`dateStart`, `dateEnd`, `dateCertainty`) are pending user approval and are not imported. Existing annotation concepts cover most remaining ABBW names; XML wrappers and edition-specific UI flags are not added automatically.

The image category offers `figure`, `seal`, `stamp` and `watermark` as simple region/whole-image annotations, with short multilingual descriptions and no default properties. Geometry belongs to the inherited selector rather than duplicated coordinate fields. These are NORI stand-off adaptations of the source concepts, not TEI XML container imports.

## Source data

The settings navigation groups all sources into semantic categories with category icons. There is one choice per concept. Explicit aliases combine e.g. `persName`/`person`, `p`/`paragraph`, `expan`/`expansion`, `hi`/`emphasised` and `del`/`deleted`, retaining all source terms. The readable canonical preset supplies the fields; otherwise source order chooses the default. Existing project aliases count as already added. Distinct meanings such as verse/manuscript line, visual emphasis/semantic emphasis, and group/organisation remain separate. Source labels are not shown in the list. A neutral whole-row action adds an annotation type, with a green plus at the end; an existing type shows a non-interactive checkmark. Property names are included in the short description. Removal stays in the annotation editor. The search stays below the scrollable list. Imports retain both the primary `vocabulary` metadata and the complete `vocabularies` source list.

- TEI: [p5subset.xml](https://www.tei-c.org/Vault/P5/4.12.0/xml/tei/odd/p5subset.xml), 588 element declarations and 544 distinct attribute definitions. Source descriptions are retained in English, German and Italian where available, with English fallback. The generated JSON resolves attribute inheritance; this does **not** decide which fields are offered to users.
- CIDOC: the official [7.1.3 RDFS implementation](https://cidoc-crm.org/rdfs/7.1.3/CIDOC_CRM_v7.1.3.rdfs). The complete generated JSON is reference material; the UI uses the small curated selection. The official specification defines 81 classes; the RDFS implementation encodes five primitive-value classes as literals.
- ATAG editor: `ab1a3775a91d6188831514f1c00020271c4c1d40`, `guidelines.hildegard.json`.
- MISO: [RAMEN-Suite/miso](https://github.com/RAMEN-Suite/miso/tree/a65897ac8469d6b8b1219fa61397e706d7785544), structural annotations and separate entity-reference handling; local ABBW and SBWI configurations informed the small structural field sets.

TEI-specific XML validation, nesting, Schematron and datatype patterns are not imported as RAMEN rules. TEI lexical unions and partial dates remain strings where narrowing their datatype would reject legitimate readings.

## Rebuild raw source data

Download the two pinned sources linked above, then run from the repository root:

```sh
python3 tools/generate-annotation-vocabularies.py /path/p5subset.xml /path/CIDOC_CRM_v7.1.3.rdfs
npx prettier --write editor/src/app/view/components/workspace/property-editor/shape-editor/annotation-vocabularies/catalogs/*.json
```

Each raw catalog records its source SHA-256. Attribution and license terms ship in `editor/public/vocabulary-notices.txt`. Review the editorial policy separately when updating a source catalog.

## Editor integration

MISO supplies native paragraph, heading, table/list and hard-break extensions independently of this picker. Its `editors.text.mappings` associates native roles with project annotation shapes; unknown mappings produce a warning and retain the native default. NORI does not enforce MISO-specific required shapes here. Reviewed against MISO `a65897ac8469d6b8b1219fa61397e706d7785544`, `client/src/store/config.ts` and `client/src/editors/text/src/extensions/index.ts`.

The curated list is a NORI modeling choice, not a restriction imposed by TEI: stand-off markup can represent many more structures. See the [TEI stand-off guidance](https://www.tei-c.org/Vault/P5/4.12.0/doc/tei-p5-doc/en/html/SA.html).
