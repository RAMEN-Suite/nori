import { RAMEN_ELEMENT } from '@ramen-suite/core/ramen';
import { type BuiltinType } from '@ramen-suite/core/model';

import { EMPTY_VALUE_RULES, writeValueRules } from '../../../../../../utils/value-rules';
import { type AnnotationPreset, type LocalizedText, type VocabularyProperty } from './annotation-vocabularies';

/** Deliberate editorial fields, not an automatic import of TEI attribute classes. */
const TEI_FIELDS: Readonly<Record<string, readonly string[]>> = {
  add: ['place'],
  g: ['ref'],
  del: ['rend'],
  unclear: ['reason', 'cert'],
  gap: ['reason', 'unit', 'quantity'],
  supplied: ['reason', 'cert'],
  damage: ['agent'],
  surplus: ['reason'],
  space: ['quantity', 'unit'],
  hi: ['rend'],
  foreign: ['xml:lang'],
  note: ['place'],
  metamark: ['function'],
  date: ['when', 'notBefore', 'notAfter'],
  time: ['when'],
  pb: ['n', 'facs'],
  cb: ['n'],
  milestone: ['unit', 'n'],
  fw: ['place'],
  l: ['n'],
  cell: ['cols', 'rows'],
  table: ['cols', 'rows'],
  measure: ['quantity', 'unit'],
  num: ['value'],
  graphic: ['url'],
  media: ['url', 'mimeType'],
  ref: ['target'],
  ptr: ['target'],
};

export function editorialTeiProperties(type: string, properties: readonly VocabularyProperty[]): readonly VocabularyProperty[] {
  const names: readonly string[] = TEI_FIELDS[type] ?? [];

  return names.flatMap((name: string): VocabularyProperty[] => {
    const property: VocabularyProperty | undefined = properties.find((item: VocabularyProperty): boolean => item.name === name);

    return property ? [property] : [];
  });
}

function words(en: string, de: string, it: string): LocalizedText {
  return { en, de, it };
}
function field(
  name: string,
  typeId: BuiltinType = 'String',
  options?: readonly string[],
  required: boolean = false,
): VocabularyProperty {
  return {
    name,
    typeId,
    bounds: { lowerBound: required ? 1 : 0, upperBound: 1 },
    ...(options
      ? {
          options,
          constraints: writeValueRules([], { ...EMPTY_VALUE_RULES, hasChoices: true, choices: options.join('\n') }, typeId, name),
        }
      : {}),
  };
}
function preset(
  type: string,
  descriptions: LocalizedText,
  properties: readonly VocabularyProperty[] = [],
  sourceType: string = type,
): AnnotationPreset {
  return { type, sourceType, descriptions, properties };
}

/** Based on the actual Hildegard guidelines; MISO structural fields supplement the edition-specific types. */
export const ATAG_PRESETS: readonly AnnotationPreset[] = [
  preset('emphasised', words('Highlighting in the source.', 'Hervorhebung in der Quelle.', 'Evidenziazione nella fonte.'), [
    field('subType', 'String', ['rubricated', 'initial', 'underlined', 'italic', 'bold', 'smallCaps'], true),
  ]),
  preset('expansion', words('An expanded abbreviation.', 'Aufgelöste Abkürzung.', 'Scioglimento di abbreviazione.')),
  preset(
    'nonLinear',
    words(
      'Text outside the main writing line.',
      'Text außerhalb der normalen Schreibzeile.',
      'Testo fuori dalla riga principale.',
    ),
    [field('subType', 'String', ['aboveLine', 'belowLine', 'marginNote'], true)],
  ),
  preset('correction', words('A correction in the source.', 'Korrektur in der Quelle.', 'Correzione nella fonte.'), [
    field('subType', 'String', ['inPlace', 'inRasura'], true),
    field('originalText'),
  ]),
  preset('deleted', words('Text deleted from the source.', 'In der Quelle gestrichener Text.', 'Testo cancellato nella fonte.'), [
    field('originalText'),
  ]),
  preset('unclear', words('An uncertain reading.', 'Unsichere Lesart.', 'Lettura incerta.')),
  preset('repeated', words('A repetition in the source.', 'Wiederholung in der Quelle.', 'Ripetizione nella fonte.')),
  preset('gap', words('Missing or omitted text.', 'Fehlender oder ausgelassener Text.', 'Testo mancante o omesso.'), [
    field('originalText'),
  ]),
  preset(
    'additionLaterHand',
    words('An addition by a later hand.', 'Ergänzung von späterer Hand.', 'Aggiunta di mano successiva.'),
  ),
  preset('head', words('A heading.', 'Überschrift.', 'Intestazione.')),
  preset('line', words('A manuscript line.', 'Handschriftenzeile.', 'Riga del manoscritto.'), [field('page'), field('url')]),
  preset(
    'transposition',
    words('Text moved to another position.', 'An eine andere Stelle versetzter Text.', 'Testo spostato in un’altra posizione.'),
  ),
  preset('commentary', words('An editorial comment.', 'Editorischer Kommentar.', 'Commento editoriale.')),
  preset(
    'sic',
    words(
      'An apparent error and its proposed correction.',
      'Vermeintlicher Fehler mit Korrekturvorschlag.',
      'Apparente errore con proposta di correzione.',
    ),
    [field('subType', 'String', ['corr', 'conj', 'reg'], true), field('corrected')],
  ),
  preset('person', words('Mention of a person.', 'Nennung einer Person.', 'Menzione di persona.')),
  preset('place', words('Mention of a place.', 'Nennung eines Ortes.', 'Menzione di luogo.')),
  preset('event', words('Mention of an event.', 'Nennung eines Ereignisses.', 'Menzione di evento.')),
  preset('concept', words('A concept discussed in the text.', 'Im Text behandelter Begriff.', 'Concetto trattato nel testo.')),
  preset(
    'imagery',
    words('Figurative language or an image.', 'Bildhafte Sprache oder Bildmotiv.', 'Linguaggio figurato o immagine.'),
  ),
  preset(
    'biblePassage',
    words('A biblical quotation or allusion.', 'Bibelzitat oder biblische Anspielung.', 'Citazione o allusione biblica.'),
  ),
  preset(
    'literatureReference',
    words('Reference to another work.', 'Verweis auf ein anderes Werk.', 'Riferimento a un’altra opera.'),
    [field('citation')],
  ),
  preset(
    'selfReference',
    words('Reference to the author’s own work.', 'Verweis auf ein eigenes Werk.', 'Riferimento a un’opera propria.'),
    [field('citation')],
  ),
  preset('paragraph', words('A paragraph.', 'Absatz.', 'Paragrafo.'), [], 'p'),
  preset('lineBreak', words('A line break.', 'Zeilenumbruch.', 'Interruzione di riga.'), [], 'lb'),
  preset('row', words('A table row.', 'Tabellenzeile.', 'Riga di tabella.')),
  preset('cell', words('A table cell.', 'Tabellenzelle.', 'Cella di tabella.'), [
    field('cols', 'Integer'),
    field('rows', 'Integer'),
  ]),
  preset('list', words('A list.', 'Liste.', 'Elenco.')),
  preset('listItem', words('An item in a list.', 'Listeneintrag.', 'Voce di elenco.'), [], 'item'),
  preset(
    'organisation',
    words('Mention of an organisation.', 'Nennung einer Organisation.', 'Menzione di organizzazione.'),
    [],
    'orgName',
  ),
];

/** A small, comprehensible selection for annotating entities; not an ontology import. */
export const CIDOC_PRESETS: readonly AnnotationPreset[] = [
  preset(
    'person',
    words('A person mentioned in the source.', 'In der Quelle genannte Person.', 'Persona menzionata nella fonte.'),
    [],
    'E21_Person',
  ),
  preset(
    'place',
    words('A place mentioned in the source.', 'In der Quelle genannter Ort.', 'Luogo menzionato nella fonte.'),
    [],
    'E53_Place',
  ),
  preset(
    'group',
    words('A group of people or an organisation.', 'Personengruppe oder Organisation.', 'Gruppo di persone o organizzazione.'),
    [],
    'E74_Group',
  ),
  preset(
    'event',
    words('An event mentioned in the source.', 'In der Quelle genanntes Ereignis.', 'Evento menzionato nella fonte.'),
    [],
    'E5_Event',
  ),
  preset('object', words('A physical object.', 'Physischer Gegenstand.', 'Oggetto fisico.'), [], 'E19_Physical_Object'),
  preset(
    'document',
    words('A document or written record.', 'Dokument oder schriftliche Aufzeichnung.', 'Documento o testimonianza scritta.'),
    [],
    'E31_Document',
  ),
  preset(
    'material',
    words(
      'A material, e.g. parchment or silver.',
      'Material, z. B. Pergament oder Silber.',
      'Materiale, ad es. pergamena o argento.',
    ),
    [],
    'E57_Material',
  ),
  preset(
    'language',
    words('A language mentioned in the source.', 'In der Quelle genannte Sprache.', 'Lingua menzionata nella fonte.'),
    [],
    'E56_Language',
  ),
];

/** Adapt correspAction/@type to separate, selectable annotation definitions. */
export const CORRESPONDENCE_PRESETS: readonly AnnotationPreset[] = [
  preset(
    'sent',
    words('The sending of a letter.', 'Versand eines Briefes.', 'Invio di una lettera.'),
    [{ name: 'date', typeId: RAMEN_ELEMENT.DATE, bounds: { lowerBound: 0, upperBound: 1 } }],
    'correspAction[@type="sent"]',
  ),
  preset(
    'received',
    words('The receipt of a letter.', 'Empfang eines Briefes.', 'Ricezione di una lettera.'),
    [{ name: 'date', typeId: RAMEN_ELEMENT.DATE, bounds: { lowerBound: 0, upperBound: 1 } }],
    'correspAction[@type="received"]',
  ),
];
