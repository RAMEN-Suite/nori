# Annotation vocabulary

`vocabulary-terms.ts` defines Nori’s annotation types and their eight categories. The [vocabulary guide](../../../../../../../../../docs/annotation-vocabulary.md) lists the types and properties.

## Maintenance

- Add descriptions in all interface languages, under 70 characters.
- Reuse the shared property definitions in `vocabulary-terms.ts`.
- Preserve aliases so existing type names remain recognised. Stored projects are not rewritten.
- Run `vocabulary-terms.spec.ts` to check model validity and unique source-term mappings, then update the guide.
