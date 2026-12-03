# Annotation vocabulary

Nori provides annotation types in eight categories, with short descriptions and optional properties. Use them as a starting point for your project.

- **Text spans and positions:** mark a passage or a point in the text, such as a paragraph or page break.
- **Properties:** record information about an annotation, such as an abbreviation’s expansion.
- **Relationships:** connect annotations to people, places or other nodes through relationship rules.

## Text structure

| Type             | Description                                    | Properties              |
| ---------------- | ---------------------------------------------- | ----------------------- |
| `paragraph`      | A paragraph.                                   |                         |
| `heading`        | A heading.                                     |                         |
| `section`        | A section, e.g. a chapter or writing session.  | `kind`, `number`        |
| `textBlock`      | A block of text without paragraphs.            |                         |
| `list`           | A list.                                        |                         |
| `listItem`       | An item in a list.                             |                         |
| `table`          | A table.                                       |                         |
| `tableRow`       | A row in a table.                              |                         |
| `tableCell`      | A cell in a table.                             | `columnSpan`, `rowSpan` |
| `verseLine`      | A line of verse.                               | `number`                |
| `stanza`         | A group of verse lines, e.g. a stanza or poem. | `number`                |
| `speech`         | A speaker’s turn in a dialogue or drama.       |                         |
| `speaker`        | The name of a speaker.                         |                         |
| `stageDirection` | A stage direction.                             |                         |

## Correspondence

| Type            | Description                                       | Properties                      |
| --------------- | ------------------------------------------------- | ------------------------------- |
| `letterOpening` | Opening of a letter, e.g. place, date & greeting. |                                 |
| `letterClosing` | Closing of a letter, e.g. farewell & signature.   |                                 |
| `salutation`    | A greeting, e.g. “Dear sister”.                   |                                 |
| `signature`     | A signature.                                      |                                 |
| `dateline`      | Place & date of writing.                          |                                 |
| `postscript`    | A postscript.                                     |                                 |
| `address`       | A postal address.                                 |                                 |
| `addressLine`   | One line of an address.                           |                                 |
| `sent`          | Sending of a letter: who, where & when.           | `date`, `notBefore`, `notAfter` |
| `received`      | Receipt of a letter: who, where & when.           | `date`, `notBefore`, `notAfter` |

## Textual changes

| Type              | Description                                             | Properties                 |
| ----------------- | ------------------------------------------------------- | -------------------------- |
| `addition`        | Text added in the source, e.g. between the lines.       | `position`, `hand`         |
| `deletion`        | Text deleted in the source.                             | `method`                   |
| `substitution`    | Text the writer replaced, e.g. by overwriting.          | `method`, `originalText`   |
| `apparentError`   | An apparent error in the source (sic) & its correction. | `correction`, `certainty`  |
| `normalisation`   | Original spelling with a normalised form.               | `normalisedForm`           |
| `abbreviation`    | An abbreviation & its expansion.                        | `expansion`                |
| `suppliedText`    | Text supplied by the editors.                           | `reason`, `certainty`      |
| `superfluousText` | Superfluous text, e.g. an accidental repetition.        | `reason`                   |
| `gap`             | Text omitted or missing in the source.                  | `reason`, `extent`, `unit` |
| `unclearReading`  | A passage that is hard to read.                         | `reason`, `certainty`      |
| `damage`          | Damage to the text carrier.                             | `cause`                    |
| `restoration`     | Deleted text the writer restored.                       |                            |
| `retracing`       | Writing traced over again.                              |                            |
| `handChange`      | A change of writer or writing tool.                     | `hand`                     |
| `metamark`        | A mark that guides reading, e.g. an insertion sign.     | `function`                 |
| `transposition`   | Text the writer moved elsewhere.                        |                            |
| `variantReading`  | A variant in another witness.                           | `reading`, `witness`       |

## Writing & layout

| Type             | Description                                            | Properties                        |
| ---------------- | ------------------------------------------------------ | --------------------------------- |
| `highlighted`    | Highlighted or emphasised text, e.g. underlined.       | `rendition`                       |
| `glyph`          | A special character or glyph.                          | `reference`                       |
| `lineBreak`      | Position where a new line starts.                      | `breaksWord`                      |
| `pageBreak`      | Position where a new page starts.                      | `page`, `facsimile`, `breaksWord` |
| `columnBreak`    | Position where a new column starts.                    | `number`                          |
| `manuscriptLine` | A whole line of the manuscript as a span.              | `page`, `facsimile`               |
| `formeWork`      | Running heads, page numbers, catchwords or signatures. | `kind`                            |
| `blankSpace`     | Space deliberately left empty.                         | `extent`, `unit`                  |

## Names & entities

| Type              | Description                                   | Properties                       |
| ----------------- | --------------------------------------------- | -------------------------------- |
| `person`          | Mention of a person.                          |                                  |
| `place`           | Mention of a place.                           |                                  |
| `organisation`    | Mention of an organisation or group.          |                                  |
| `event`           | Mention of an event.                          |                                  |
| `concept`         | A term or concept.                            |                                  |
| `object`          | Mention of a physical object.                 |                                  |
| `document`        | Mention of an archival document, e.g. a deed. |                                  |
| `material`        | A material, e.g. parchment or silver.         |                                  |
| `language`        | Mention of a language.                        |                                  |
| `role`            | A role, title or occupation, e.g. bishop.     |                                  |
| `indirectMention` | An indirect mention, e.g. “my brother”.       |                                  |
| `date`            | A date or period.                             | `date`, `notBefore`, `notAfter`  |
| `time`            | A time of day.                                | `time`                           |
| `number`          | A number.                                     | `value`                          |
| `measurement`     | A quantity with a unit, e.g. 3 ells.          | `quantity`, `unit`               |
| `alternativeName` | Another name for a register entry.            | `name`                           |
| `authorityRecord` | Link to an authority file, e.g. GND.          | `identifier`, `authority`, `url` |

## References

| Type                     | Description                                 | Properties         |
| ------------------------ | ------------------------------------------- | ------------------ |
| `crossReference`         | A reference to another passage or resource. | `target`           |
| `bibliographicReference` | A reference to a work or literature.        |                    |
| `bibleReference`         | A biblical quotation or allusion.           |                    |
| `workTitle`              | The title of a work.                        |                    |
| `quotation`              | A quotation from another text.              |                    |
| `directSpeech`           | Direct speech or quoted words.              |                    |
| `note`                   | A note in the source.                       | `position`, `hand` |
| `editorialComment`       | An editorial comment on a passage.          |                    |

## Language

| Type              | Description                         | Properties |
| ----------------- | ----------------------------------- | ---------- |
| `foreignLanguage` | Text in another language.           | `language` |
| `word`            | A word.                             | `lemma`    |
| `sentence`        | A sentence.                         |            |
| `phrase`          | A phrase.                           |            |
| `punctuation`     | A punctuation mark.                 |            |
| `gloss`           | An explanation of a word or phrase. |            |
| `imagery`         | Figurative language or imagery.     |            |

## Images & scans

| Type          | Description                 | Properties |
| ------------- | --------------------------- | ---------- |
| `figure`      | An illustration or drawing. |            |
| `seal`        | A seal.                     |            |
| `stamp`       | A stamp or postmark.        |            |
| `watermark`   | A watermark in the paper.   |            |
| `imageRegion` | A region of a page image.   |            |

## Existing names

Earlier names remain recognised. For example, `headerFooter` and `fw` are aliases of `formeWork`. Stored project definitions are not renamed automatically.

## Further reading

For related terminology, see [TEI P5](https://www.tei-c.org/Vault/P5/4.12.0/) and [CIDOC CRM](https://cidoc-crm.org/html/cidoc_crm_v7.1.3.html).

Definitions and translations are maintained in [`vocabulary-terms.ts`](../editor/src/app/view/components/workspace/property-editor/shape-editor/annotation-vocabularies/vocabulary-terms.ts).
