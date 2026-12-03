# Annotation vocabulary

`vocabulary-terms.ts` is Nori's own annotation vocabulary. It merges what TEI P5 4.12.0, the ATAG Hildegard guidelines and CIDOC CRM 7.1.3 offer for digital editions into one list with readable names, grouped into eight categories.

## Principles

- **Stand-off, not XML.** Each type marks a span or a position in a text, or describes a register entry. XML wrappers and container elements (`choice`, `addSpan`, `teiHeader`) have no equivalent; the selector holds the position.
- **One type per concept.** Paired TEI elements become one annotation with a property: `abbreviation` carries its `expansion`, `apparentError` its `correction` and `normalisation` its `normalisedForm`.
- **Links are relationships.** Mentions such as `person` or `place` carry no ID fields. They refer to register entities through the project's relationship rules.
- **Typed values.** Dates use RAMEN `Date` (`date`, `notBefore`, `notAfter`), links use `URI`, and closed lists use value rules.
- **Equivalents stay visible.** Each type lists its TEI, ATAG or CIDOC terms. Adding a type stores them in `ext.vocabularies`, and earlier names such as `persName` or `pb` still count as already added.

## Changing the vocabulary

Add or change a term in `vocabulary-terms.ts` with descriptions in all interface languages (under 70 characters). Reuse the shared property definitions at the top of the file. `vocabulary-terms.spec.ts` checks that every term creates a valid RAMEN model and that each source term maps to one type. Existing projects are never rewritten.

The full list with all equivalents is in [docs/annotation-vocabulary.md](../../../../../../../../../docs/annotation-vocabulary.md). Regenerate it when the terms change. Only names and identifiers of the sources are referenced; no source data is bundled.
