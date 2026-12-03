# Annotation vocabulary

Nori offers its own annotation vocabulary instead of importing TEI, ATAG or CIDOC CRM. Each type has a readable name, a short description in all interface languages and, where useful, a few typed properties. The columns on the right show what the type is called in the other vocabularies; the editor shows the same equivalents below each type.

The source of truth is `editor/src/app/view/components/workspace/property-editor/shape-editor/annotation-vocabularies/vocabulary-terms.ts`; regenerate this table when it changes.

## Principles

- **Stand-off, not XML.** A type marks a span or a position in a text, or describes a register entry. XML wrappers and containers have no equivalent: the selector holds the position.
- **One type per concept.** Paired TEI elements become one annotation with a property, e.g. `abbreviation` with `expansion` instead of `abbr` and `expan`.
- **Links are relationships.** Mentions such as `person` carry no ID fields; they refer to register entities through the project’s relationship rules.
- **Typed values.** Dates use RAMEN `Date`, links use `URI`, closed lists use value rules.
- **Earlier names still count.** Projects that use `persName`, `pb` or other source terms see the matching type as already added.

## Text structure

| Type             | Description                                    | Properties              | TEI       | ATAG        | CIDOC CRM |
| ---------------- | ---------------------------------------------- | ----------------------- | --------- | ----------- | --------- |
| `paragraph`      | A paragraph.                                   |                         | `p`       | `paragraph` |           |
| `heading`        | A heading.                                     |                         | `head`    | `head`      |           |
| `section`        | A section, e.g. a chapter or writing session.  | `kind`, `number`        | `div`     |             |           |
| `textBlock`      | A block of text without paragraphs.            |                         | `ab`      |             |           |
| `list`           | A list.                                        |                         | `list`    | `list`      |           |
| `listItem`       | An item in a list.                             |                         | `item`    | `listItem`  |           |
| `table`          | A table.                                       |                         | `table`   |             |           |
| `tableRow`       | A row in a table.                              |                         | `row`     | `row`       |           |
| `tableCell`      | A cell in a table.                             | `columnSpan`, `rowSpan` | `cell`    | `cell`      |           |
| `verseLine`      | A line of verse.                               | `number`                | `l`       |             |           |
| `stanza`         | A group of verse lines, e.g. a stanza or poem. | `number`                | `lg`      |             |           |
| `speech`         | A speaker’s turn in a dialogue or drama.       |                         | `sp`      |             |           |
| `speaker`        | The name of a speaker.                         |                         | `speaker` |             |           |
| `stageDirection` | A stage direction.                             |                         | `stage`   |             |           |

## Correspondence

| Type            | Description                                       | Properties                      | TEI                               | ATAG | CIDOC CRM |
| --------------- | ------------------------------------------------- | ------------------------------- | --------------------------------- | ---- | --------- |
| `letterOpening` | Opening of a letter, e.g. place, date & greeting. |                                 | `opener`                          |      |           |
| `letterClosing` | Closing of a letter, e.g. farewell & signature.   |                                 | `closer`                          |      |           |
| `salutation`    | A greeting, e.g. “Dear sister”.                   |                                 | `salute`                          |      |           |
| `signature`     | A signature.                                      |                                 | `signed`                          |      |           |
| `dateline`      | Place & date of writing.                          |                                 | `dateline`                        |      |           |
| `postscript`    | A postscript.                                     |                                 | `postscript`                      |      |           |
| `address`       | A postal address.                                 |                                 | `address`                         |      |           |
| `addressLine`   | One line of an address.                           |                                 | `addrLine`                        |      |           |
| `sent`          | Sending of a letter: who, where & when.           | `date`, `notBefore`, `notAfter` | `correspAction[@type="sent"]`     |      |           |
| `received`      | Receipt of a letter: who, where & when.           | `date`, `notBefore`, `notAfter` | `correspAction[@type="received"]` |      |           |

## Textual changes

| Type              | Description                                             | Properties                 | TEI                         | ATAG                             | CIDOC CRM |
| ----------------- | ------------------------------------------------------- | -------------------------- | --------------------------- | -------------------------------- | --------- |
| `addition`        | Text added in the source, e.g. between the lines.       | `position`, `hand`         | `add`                       | `additionLaterHand`, `nonLinear` |           |
| `deletion`        | Text deleted in the source.                             | `method`                   | `del`                       | `deleted`                        |           |
| `substitution`    | Text the writer replaced, e.g. by overwriting.          | `method`, `originalText`   | `subst`                     | `correction`                     |           |
| `apparentError`   | An apparent error in the source (sic) & its correction. | `correction`, `certainty`  | `sic`, `corr`               | `sic`                            |           |
| `normalisation`   | Original spelling with a normalised form.               | `normalisedForm`           | `orig`, `reg`               |                                  |           |
| `abbreviation`    | An abbreviation & its expansion.                        | `expansion`                | `abbr`, `expan`, `ex`, `am` | `expansion`                      |           |
| `suppliedText`    | Text supplied by the editors.                           | `reason`, `certainty`      | `supplied`                  |                                  |           |
| `superfluousText` | Superfluous text, e.g. an accidental repetition.        | `reason`                   | `surplus`                   | `repeated`                       |           |
| `gap`             | Text omitted or missing in the source.                  | `reason`, `extent`, `unit` | `gap`                       | `gap`                            |           |
| `unclearReading`  | A passage that is hard to read.                         | `reason`, `certainty`      | `unclear`                   | `unclear`                        |           |
| `damage`          | Damage to the text carrier.                             | `cause`                    | `damage`                    |                                  |           |
| `restoration`     | Deleted text the writer restored.                       |                            | `restore`                   |                                  |           |
| `retracing`       | Writing traced over again.                              |                            | `retrace`                   |                                  |           |
| `handChange`      | A change of writer or writing tool.                     | `hand`                     | `handShift`                 |                                  |           |
| `metamark`        | A mark that guides reading, e.g. an insertion sign.     | `function`                 | `metamark`                  |                                  |           |
| `transposition`   | Text the writer moved elsewhere.                        |                            | `transpose`                 | `transposition`                  |           |
| `variantReading`  | A variant in another witness.                           | `reading`, `witness`       | `app`, `rdg`                |                                  |           |

## Writing & layout

| Type             | Description                                            | Properties                        | TEI          | ATAG         | CIDOC CRM |
| ---------------- | ------------------------------------------------------ | --------------------------------- | ------------ | ------------ | --------- |
| `highlighted`    | Highlighted or emphasised text, e.g. underlined.       | `rendition`                       | `hi`, `emph` | `emphasised` |           |
| `glyph`          | A special character or glyph.                          | `reference`                       | `g`          |              |           |
| `lineBreak`      | Position where a new line starts.                      | `breaksWord`                      | `lb`         | `lineBreak`  |           |
| `pageBreak`      | Position where a new page starts.                      | `page`, `facsimile`, `breaksWord` | `pb`         |              |           |
| `columnBreak`    | Position where a new column starts.                    | `number`                          | `cb`         |              |           |
| `manuscriptLine` | A whole line of the manuscript as a span.              | `page`, `facsimile`               |              | `line`       |           |
| `formeWork`      | Running heads, page numbers, catchwords or signatures. | `kind`                            | `fw`         |              |           |
| `blankSpace`     | Space deliberately left empty.                         | `extent`, `unit`                  | `space`      |              |           |

## Names & entities

| Type              | Description                                   | Properties                       | TEI          | ATAG           | CIDOC CRM             |
| ----------------- | --------------------------------------------- | -------------------------------- | ------------ | -------------- | --------------------- |
| `person`          | Mention of a person.                          |                                  | `persName`   | `person`       | `E21_Person`          |
| `place`           | Mention of a place.                           |                                  | `placeName`  | `place`        | `E53_Place`           |
| `organisation`    | Mention of an organisation or group.          |                                  | `orgName`    | `organisation` | `E74_Group`           |
| `event`           | Mention of an event.                          |                                  |              | `event`        | `E5_Event`            |
| `concept`         | A term or concept.                            |                                  | `term`       | `concept`      | `E55_Type`            |
| `object`          | Mention of a physical object.                 |                                  | `objectName` |                | `E19_Physical_Object` |
| `document`        | Mention of an archival document, e.g. a deed. |                                  |              |                | `E31_Document`        |
| `material`        | A material, e.g. parchment or silver.         |                                  |              |                | `E57_Material`        |
| `language`        | Mention of a language.                        |                                  |              |                | `E56_Language`        |
| `role`            | A role, title or occupation, e.g. bishop.     |                                  | `roleName`   |                |                       |
| `indirectMention` | An indirect mention, e.g. “my brother”.       |                                  | `rs`         |                |                       |
| `date`            | A date or period.                             | `date`, `notBefore`, `notAfter`  | `date`       |                | `E52_Time-Span`       |
| `time`            | A time of day.                                | `time`                           | `time`       |                |                       |
| `number`          | A number.                                     | `value`                          | `num`        |                |                       |
| `measurement`     | A quantity with a unit, e.g. 3 ells.          | `quantity`, `unit`               | `measure`    |                |                       |
| `alternativeName` | Another name for a register entry.            | `name`                           |              |                | `E41_Appellation`     |
| `authorityRecord` | Link to an authority file, e.g. GND.          | `identifier`, `authority`, `url` | `idno`       |                | `E42_Identifier`      |

## References

| Type                     | Description                                 | Properties         | TEI            | ATAG                                   | CIDOC CRM |
| ------------------------ | ------------------------------------------- | ------------------ | -------------- | -------------------------------------- | --------- |
| `crossReference`         | A reference to another passage or resource. | `target`           | `ref`, `ptr`   |                                        |           |
| `bibliographicReference` | A reference to a work or literature.        |                    | `bibl`         | `literatureReference`, `selfReference` |           |
| `bibleReference`         | A biblical quotation or allusion.           |                    |                | `biblePassage`                         |           |
| `workTitle`              | The title of a work.                        |                    | `title`        |                                        |           |
| `quotation`              | A quotation from another text.              |                    | `quote`, `cit` |                                        |           |
| `directSpeech`           | Direct speech or quoted words.              |                    | `q`            |                                        |           |
| `note`                   | A note in the source.                       | `position`, `hand` | `note`         |                                        |           |
| `editorialComment`       | An editorial comment on a passage.          |                    |                | `commentary`                           |           |

## Language

| Type              | Description                         | Properties | TEI       | ATAG      | CIDOC CRM |
| ----------------- | ----------------------------------- | ---------- | --------- | --------- | --------- |
| `foreignLanguage` | Text in another language.           | `language` | `foreign` |           |           |
| `word`            | A word.                             | `lemma`    | `w`       |           |           |
| `sentence`        | A sentence.                         |            | `s`       |           |           |
| `phrase`          | A phrase.                           |            | `phr`     |           |           |
| `punctuation`     | A punctuation mark.                 |            | `pc`      |           |           |
| `gloss`           | An explanation of a word or phrase. |            | `gloss`   |           |           |
| `imagery`         | Figurative language or imagery.     |            |           | `imagery` |           |

## Images & scans

| Type          | Description                 | Properties | TEI               | ATAG | CIDOC CRM |
| ------------- | --------------------------- | ---------- | ----------------- | ---- | --------- |
| `figure`      | An illustration or drawing. |            | `figure`          |      |           |
| `seal`        | A seal.                     |            | `seal`            |      |           |
| `stamp`       | A stamp or postmark.        |            | `stamp`           |      |           |
| `watermark`   | A watermark in the paper.   |            | `watermark`       |      |           |
| `imageRegion` | A region of a page image.   |            | `zone`, `surface` |      |           |

## Not offered

These source terms have no type of their own, because stand-off annotation or other types already cover them:

- **TEI containers and wrappers:** `choice`, `addSpan`, `delSpan`, `teiHeader` and similar. Spans and selectors replace them.
- **TEI `milestone`:** sections are spans (`section`), so no boundary marker is needed.
- **TEI `label`, `m`, `mentioned`, `name`:** rarely needed in editions; use `listItem`, `word`, `concept`, `object` or `place` instead.

## Sources

- [TEI P5 4.12.0](https://www.tei-c.org/Vault/P5/4.12.0/) element names
- [ATAG Hildegard guidelines](https://github.com/THM-Graphs/atag-editor/blob/ab1a3775a91d6188831514f1c00020271c4c1d40/guidelines.hildegard.json) annotation types
- [CIDOC CRM 7.1.3](https://cidoc-crm.org/html/cidoc_crm_v7.1.3.html) class identifiers

Only names and identifiers are referenced; Nori bundles no data from these sources.

`formeWork` corresponds to TEI `fw`. Earlier `headerFooter` and `fw` names are recognised as aliases; stored project definitions are not renamed automatically.
