import { type BuiltinType, type TypeRef } from '@ramen-suite/core/model';
import { RAMEN_ELEMENT } from '@ramen-suite/core/ramen';

import { EMPTY_VALUE_RULES, writeValueRules } from '../../../../../../utils/value-rules';
import {
  type LocalizedText,
  type VocabularyCategory,
  type VocabularyProperty,
  type VocabularySource,
  type VocabularyTerm,
} from './annotation-vocabularies';

function text(en: string, de: string, it: string, fr: string, es: string): LocalizedText {
  return { en, de, it, fr, es };
}

function field(name: string, typeId: TypeRef, descriptions: LocalizedText, multiple: boolean = false): VocabularyProperty {
  return { name, typeId, descriptions, bounds: { lowerBound: 0, upperBound: multiple ? -1 : 1 } };
}

function choice(name: string, options: readonly string[], descriptions: LocalizedText): VocabularyProperty {
  const typeId: BuiltinType = 'String';
  const rules: ReturnType<typeof writeValueRules> = writeValueRules(
    [],
    { ...EMPTY_VALUE_RULES, hasChoices: true, choices: options.join('\n') },
    typeId,
    name,
  );

  return { ...field(name, typeId, descriptions), options, constraints: rules };
}

type SourceKey = `${VocabularySource['vocabulary']}:${string}`;

const SOURCE_VOCABULARIES: readonly VocabularySource['vocabulary'][] = ['tei', 'atag', 'cidoc'];

function source(key: SourceKey): VocabularySource {
  const vocabulary: VocabularySource['vocabulary'] =
    SOURCE_VOCABULARIES.find((id: VocabularySource['vocabulary']): boolean => key.startsWith(id + ':')) ?? 'tei';

  return { vocabulary, term: key.slice(vocabulary.length + 1) };
}

function term(
  type: string,
  category: VocabularyCategory,
  sources: readonly SourceKey[],
  descriptions: LocalizedText,
  properties: readonly VocabularyProperty[] = [],
): VocabularyTerm {
  return { type, category, descriptions, properties, sources: sources.map(source) };
}

const REASON: VocabularyProperty = field(
  'reason',
  'String',
  text(
    'Why, e.g. illegible or damaged.',
    'Grund, z. B. unleserlich oder beschädigt.',
    'Motivo, ad es. illeggibile o danneggiato.',
    'Raison, p. ex. illisible ou endommagé.',
    'Motivo, p. ej. ilegible o dañado.',
  ),
);
const CERTAINTY: VocabularyProperty = choice(
  'certainty',
  ['high', 'medium', 'low'],
  text(
    'How certain the reading is.',
    'Wie sicher die Lesung ist.',
    'Quanto è certa la lettura.',
    'Degré de certitude de la lecture.',
    'Grado de certeza de la lectura.',
  ),
);
const HAND: VocabularyProperty = field(
  'hand',
  'String',
  text(
    'Writer, e.g. a later hand.',
    'Schreiber, z. B. eine spätere Hand.',
    'Mano, ad es. una mano successiva.',
    'Main, p. ex. une main postérieure.',
    'Mano, p. ej. una mano posterior.',
  ),
);
const POSITION: VocabularyProperty = choice(
  'position',
  ['above', 'below', 'margin', 'inline'],
  text(
    'Where it appears on the page.',
    'Wo es auf der Seite steht.',
    'Dove si trova sulla pagina.',
    'Emplacement sur la page.',
    'Dónde aparece en la página.',
  ),
);
const EXTENT: VocabularyProperty = field(
  'extent',
  'Integer',
  text('How much, e.g. 3.', 'Umfang, z. B. 3.', 'Quantità, ad es. 3.', 'Étendue, p. ex. 3.', 'Extensión, p. ej. 3.'),
);
const UNIT: VocabularyProperty = choice(
  'unit',
  ['characters', 'words', 'lines', 'pages'],
  text('Unit of the extent.', 'Einheit des Umfangs.', 'Unità della quantità.', 'Unité de l’étendue.', 'Unidad de la extensión.'),
);
const RENDITION: VocabularyProperty = choice(
  'rendition',
  ['underlined', 'italic', 'bold', 'spaced', 'superscript', 'smallCaps', 'rubricated', 'initial'],
  text(
    'How the text looks in the source.',
    'Wie der Text in der Quelle aussieht.',
    'Aspetto del testo nella fonte.',
    'Aspect du texte dans la source.',
    'Aspecto del texto en la fuente.',
  ),
);
const METHOD: VocabularyProperty = choice(
  'method',
  ['struckThrough', 'erased', 'overwritten', 'blackedOut'],
  text(
    'How the text was changed.',
    'Wie der Text verändert wurde.',
    'Come è stato modificato il testo.',
    'Manière dont le texte a été modifié.',
    'Cómo se modificó el texto.',
  ),
);
const ORIGINAL_TEXT: VocabularyProperty = field(
  'originalText',
  'String',
  text(
    'The replaced wording.',
    'Der ersetzte Wortlaut.',
    'La formulazione sostituita.',
    'La formulation remplacée.',
    'El texto sustituido.',
  ),
);
const CORRECTION: VocabularyProperty = field(
  'correction',
  'String',
  text(
    'The corrected reading.',
    'Die korrigierte Lesung.',
    'La lettura corretta.',
    'La leçon corrigée.',
    'La lectura corregida.',
  ),
);
const NORMALISED_FORM: VocabularyProperty = field(
  'normalisedForm',
  'String',
  text(
    'The normalised spelling.',
    'Die normalisierte Schreibung.',
    'La grafia normalizzata.',
    'La graphie normalisée.',
    'La grafía normalizada.',
  ),
);
const EXPANSION: VocabularyProperty = field(
  'expansion',
  'String',
  text('The written-out form.', 'Die aufgelöste Form.', 'La forma sciolta.', 'La forme développée.', 'La forma desarrollada.'),
);
const DATE: VocabularyProperty = field(
  'date',
  RAMEN_ELEMENT.DATE,
  text('Exact date.', 'Genaues Datum.', 'Data esatta.', 'Date exacte.', 'Fecha exacta.'),
);
const NOT_BEFORE: VocabularyProperty = field(
  'notBefore',
  RAMEN_ELEMENT.DATE,
  text(
    'Earliest possible date.',
    'Frühestes mögliches Datum.',
    'Data più antica possibile.',
    'Date la plus ancienne possible.',
    'Fecha más temprana posible.',
  ),
);
const NOT_AFTER: VocabularyProperty = field(
  'notAfter',
  RAMEN_ELEMENT.DATE,
  text(
    'Latest possible date.',
    'Spätestes mögliches Datum.',
    'Data più recente possibile.',
    'Date la plus tardive possible.',
    'Fecha más tardía posible.',
  ),
);
const PAGE: VocabularyProperty = field(
  'page',
  'String',
  text(
    'Page or folio, e.g. 12r.',
    'Seite oder Blatt, z. B. 12r.',
    'Pagina o carta, ad es. 12r.',
    'Page ou folio, p. ex. 12r.',
    'Página o folio, p. ej. 12r.',
  ),
);
const FACSIMILE: VocabularyProperty = field(
  'facsimile',
  RAMEN_ELEMENT.URI,
  text(
    'Link to the page image.',
    'Link zum Seitenbild.',
    'Link all’immagine della pagina.',
    'Lien vers l’image de la page.',
    'Enlace a la imagen de la página.',
  ),
);
const BREAKS_WORD: VocabularyProperty = field(
  'breaksWord',
  'Boolean',
  text(
    'Whether the break splits a word.',
    'Ob der Umbruch ein Wort trennt.',
    'Se l’interruzione divide una parola.',
    'Si la coupure divise un mot.',
    'Si el salto divide una palabra.',
  ),
);
const NUMBER: VocabularyProperty = field(
  'number',
  'String',
  text(
    'Number or label, e.g. 3 or IV.',
    'Nummer oder Zählung, z. B. 3 oder IV.',
    'Numero o etichetta, ad es. 3 o IV.',
    'Numéro ou repère, p. ex. 3 ou IV.',
    'Número o etiqueta, p. ej. 3 o IV.',
  ),
);
const TARGET: VocabularyProperty = field(
  'target',
  RAMEN_ELEMENT.URI,
  text(
    'Link target, e.g. a URL.',
    'Linkziel, z. B. eine URL.',
    'Destinazione del link, ad es. un URL.',
    'Cible du lien, p. ex. une URL.',
    'Destino del enlace, p. ej. una URL.',
  ),
);
const LANGUAGE: VocabularyProperty = field(
  'language',
  'String',
  text(
    'Language code, e.g. la or fr.',
    'Sprachcode, z. B. la oder fr.',
    'Codice lingua, ad es. la o fr.',
    'Code de langue, p. ex. la ou fr.',
    'Código de idioma, p. ej. la o fr.',
  ),
);
const LEMMA: VocabularyProperty = field(
  'lemma',
  'String',
  text(
    'Dictionary form of the word.',
    'Grundform des Wortes.',
    'Forma di dizionario della parola.',
    'Forme de dictionnaire du mot.',
    'Forma de diccionario de la palabra.',
  ),
);
const SECTION_KIND: VocabularyProperty = field(
  'kind',
  'String',
  text(
    'Kind, e.g. chapter or writing session.',
    'Art, z. B. Kapitel oder Schreibsitzung.',
    'Tipo, ad es. capitolo o sessione di scrittura.',
    'Type, p. ex. chapitre ou session d’écriture.',
    'Tipo, p. ej. capítulo o sesión de escritura.',
  ),
);
const FURNITURE_KIND: VocabularyProperty = choice(
  'kind',
  ['runningHead', 'pageNumber', 'catchword', 'signatureMark'],
  text(
    'What it is, e.g. a page number.',
    'Was es ist, z. B. eine Seitenzahl.',
    'Che cos’è, ad es. un numero di pagina.',
    'Nature, p. ex. un numéro de page.',
    'Qué es, p. ej. un número de página.',
  ),
);
const COLUMN_SPAN: VocabularyProperty = field(
  'columnSpan',
  'Integer',
  text(
    'Columns the cell spans.',
    'Überspannte Spalten.',
    'Colonne occupate dalla cella.',
    'Colonnes couvertes.',
    'Columnas que ocupa la celda.',
  ),
);
const ROW_SPAN: VocabularyProperty = field(
  'rowSpan',
  'Integer',
  text(
    'Rows the cell spans.',
    'Überspannte Zeilen.',
    'Righe occupate dalla cella.',
    'Lignes couvertes.',
    'Filas que ocupa la celda.',
  ),
);
const CAUSE: VocabularyProperty = field(
  'cause',
  'String',
  text(
    'Cause, e.g. water or fire.',
    'Ursache, z. B. Wasser oder Feuer.',
    'Causa, ad es. acqua o fuoco.',
    'Cause, p. ex. eau ou feu.',
    'Causa, p. ej. agua o fuego.',
  ),
);
const FUNCTION: VocabularyProperty = field(
  'function',
  'String',
  text(
    'Purpose, e.g. insertion.',
    'Zweck, z. B. Einfügung.',
    'Funzione, ad es. inserimento.',
    'Fonction, p. ex. insertion.',
    'Función, p. ej. inserción.',
  ),
);
const READING: VocabularyProperty = field(
  'reading',
  'String',
  text(
    'Wording in the other witness.',
    'Wortlaut im anderen Textzeugen.',
    'Lezione nell’altro testimone.',
    'Leçon de l’autre témoin.',
    'Lectura del otro testimonio.',
  ),
);
const WITNESS: VocabularyProperty = field(
  'witness',
  'String',
  text(
    'Witnesses with this reading.',
    'Textzeugen mit dieser Lesart.',
    'Testimoni con questa lezione.',
    'Témoins portant cette leçon.',
    'Testimonios con esta lectura.',
  ),
  true,
);
const GLYPH_REFERENCE: VocabularyProperty = field(
  'reference',
  RAMEN_ELEMENT.URI,
  text(
    'Link to a description of the character.',
    'Link zur Beschreibung des Zeichens.',
    'Link alla descrizione del carattere.',
    'Lien vers la description du caractère.',
    'Enlace a la descripción del carácter.',
  ),
);
const TIME: VocabularyProperty = field(
  'time',
  'String',
  text('Time, e.g. 14:30.', 'Uhrzeit, z. B. 14:30.', 'Ora, ad es. 14:30.', 'Heure, p. ex. 14:30.', 'Hora, p. ej. 14:30.'),
);
const VALUE: VocabularyProperty = field(
  'value',
  'Float',
  text('Numeric value.', 'Zahlenwert.', 'Valore numerico.', 'Valeur numérique.', 'Valor numérico.'),
);
const QUANTITY: VocabularyProperty = field(
  'quantity',
  'Float',
  text('Amount, e.g. 3.', 'Menge, z. B. 3.', 'Quantità, ad es. 3.', 'Quantité, p. ex. 3.', 'Cantidad, p. ej. 3.'),
);
const MEASURE_UNIT: VocabularyProperty = field(
  'unit',
  'String',
  text(
    'Unit, e.g. ell or florin.',
    'Einheit, z. B. Elle oder Gulden.',
    'Unità, ad es. braccio o fiorino.',
    'Unité, p. ex. aune ou florin.',
    'Unidad, p. ej. vara o florín.',
  ),
);
const NAME: VocabularyProperty = field(
  'name',
  'String',
  text('The other name.', 'Der weitere Name.', 'L’altro nome.', 'L’autre nom.', 'El otro nombre.'),
);
const IDENTIFIER: VocabularyProperty = field(
  'identifier',
  'String',
  text(
    'Identifier in the authority file.',
    'Kennung in der Normdatei.',
    'Identificativo nel file d’autorità.',
    'Identifiant dans le référentiel.',
    'Identificador en el registro de autoridad.',
  ),
);
const AUTHORITY: VocabularyProperty = field(
  'authority',
  'String',
  text(
    'Authority file, e.g. GND or VIAF.',
    'Normdatei, z. B. GND oder VIAF.',
    'File d’autorità, ad es. GND o VIAF.',
    'Référentiel, p. ex. GND ou VIAF.',
    'Registro de autoridad, p. ej. GND o VIAF.',
  ),
);
const AUTHORITY_URL: VocabularyProperty = field(
  'url',
  RAMEN_ELEMENT.URI,
  text(
    'Link to the authority record.',
    'Link zum Normdatensatz.',
    'Link al record d’autorità.',
    'Lien vers la notice d’autorité.',
    'Enlace al registro de autoridad.',
  ),
);

const STRUCTURE: readonly VocabularyTerm[] = [
  term(
    'paragraph',
    'structure',
    ['tei:p', 'atag:paragraph'],
    text('A paragraph.', 'Ein Absatz.', 'Un paragrafo.', 'Un paragraphe.', 'Un párrafo.'),
  ),
  term(
    'heading',
    'structure',
    ['tei:head', 'atag:head'],
    text('A heading.', 'Eine Überschrift.', 'Un titolo.', 'Un titre.', 'Un encabezado.'),
  ),
  term(
    'section',
    'structure',
    ['tei:div'],
    text(
      'A section, e.g. a chapter or writing session.',
      'Ein Abschnitt, z. B. Kapitel oder Schreibsitzung.',
      'Una sezione, ad es. capitolo o sessione di scrittura.',
      'Une section, p. ex. chapitre ou session d’écriture.',
      'Una sección, p. ej. capítulo o sesión de escritura.',
    ),
    [SECTION_KIND, NUMBER],
  ),
  term(
    'textBlock',
    'structure',
    ['tei:ab'],
    text(
      'A block of text without paragraphs.',
      'Ein Textblock ohne Absätze.',
      'Un blocco di testo senza paragrafi.',
      'Un bloc de texte sans paragraphes.',
      'Un bloque de texto sin párrafos.',
    ),
  ),
  term('list', 'structure', ['tei:list', 'atag:list'], text('A list.', 'Eine Liste.', 'Un elenco.', 'Une liste.', 'Una lista.')),
  term(
    'listItem',
    'structure',
    ['tei:item', 'atag:listItem'],
    text('An item in a list.', 'Ein Listeneintrag.', 'Una voce di elenco.', 'Un élément de liste.', 'Un elemento de lista.'),
  ),
  term('table', 'structure', ['tei:table'], text('A table.', 'Eine Tabelle.', 'Una tabella.', 'Un tableau.', 'Una tabla.')),
  term(
    'tableRow',
    'structure',
    ['tei:row', 'atag:row'],
    text('A row in a table.', 'Eine Tabellenzeile.', 'Una riga di tabella.', 'Une ligne de tableau.', 'Una fila de tabla.'),
  ),
  term(
    'tableCell',
    'structure',
    ['tei:cell', 'atag:cell'],
    text('A cell in a table.', 'Eine Tabellenzelle.', 'Una cella di tabella.', 'Une cellule de tableau.', 'Una celda de tabla.'),
    [COLUMN_SPAN, ROW_SPAN],
  ),
  term('verseLine', 'structure', ['tei:l'], text('A line of verse.', 'Eine Verszeile.', 'Un verso.', 'Un vers.', 'Un verso.'), [
    NUMBER,
  ]),
  term(
    'stanza',
    'structure',
    ['tei:lg'],
    text(
      'A group of verse lines, e.g. a stanza or poem.',
      'Eine Versgruppe, z. B. Strophe oder Gedicht.',
      'Un gruppo di versi, ad es. strofa o poesia.',
      'Un groupe de vers, p. ex. strophe ou poème.',
      'Un grupo de versos, p. ej. estrofa o poema.',
    ),
    [NUMBER],
  ),
  term(
    'speech',
    'structure',
    ['tei:sp'],
    text(
      'A speaker’s turn in a dialogue or drama.',
      'Eine Sprechpartie in Dialog oder Drama.',
      'Una battuta in un dialogo o dramma.',
      'Une réplique dans un dialogue ou un drame.',
      'Un parlamento en un diálogo o drama.',
    ),
  ),
  term(
    'speaker',
    'structure',
    ['tei:speaker'],
    text(
      'The name of a speaker.',
      'Der Name einer sprechenden Person.',
      'Il nome di chi parla.',
      'Le nom d’un locuteur.',
      'El nombre de quien habla.',
    ),
  ),
  term(
    'stageDirection',
    'structure',
    ['tei:stage'],
    text('A stage direction.', 'Eine Regieanweisung.', 'Una didascalia.', 'Une didascalie.', 'Una acotación.'),
  ),
];

const CORRESPONDENCE: readonly VocabularyTerm[] = [
  term(
    'letterOpening',
    'correspondence',
    ['tei:opener'],
    text(
      'Opening of a letter, e.g. place, date & greeting.',
      'Briefanfang, z. B. Ort, Datum & Anrede.',
      'Apertura di una lettera, ad es. luogo, data & saluto.',
      'Début d’une lettre, p. ex. lieu, date & salutation.',
      'Inicio de una carta, p. ej. lugar, fecha & saludo.',
    ),
  ),
  term(
    'letterClosing',
    'correspondence',
    ['tei:closer'],
    text(
      'Closing of a letter, e.g. farewell & signature.',
      'Briefschluss, z. B. Grußformel & Unterschrift.',
      'Chiusura di una lettera, ad es. congedo & firma.',
      'Fin d’une lettre, p. ex. formule finale & signature.',
      'Cierre de una carta, p. ej. despedida & firma.',
    ),
  ),
  term(
    'salutation',
    'correspondence',
    ['tei:salute'],
    text(
      'A greeting, e.g. “Dear sister”.',
      'Eine Anrede, z. B. „Liebe Schwester“.',
      'Un saluto, ad es. “Cara sorella”.',
      'Une salutation, p. ex. « Chère sœur ».',
      'Un saludo, p. ej. «Querida hermana».',
    ),
  ),
  term(
    'signature',
    'correspondence',
    ['tei:signed'],
    text('A signature.', 'Eine Unterschrift.', 'Una firma.', 'Une signature.', 'Una firma.'),
  ),
  term(
    'dateline',
    'correspondence',
    ['tei:dateline'],
    text(
      'Place & date of writing.',
      'Ort & Datum der Niederschrift.',
      'Luogo & data di scrittura.',
      'Lieu & date de rédaction.',
      'Lugar & fecha de escritura.',
    ),
  ),
  term(
    'postscript',
    'correspondence',
    ['tei:postscript'],
    text('A postscript.', 'Eine Nachschrift.', 'Un poscritto.', 'Un post-scriptum.', 'Una posdata.'),
  ),
  term(
    'address',
    'correspondence',
    ['tei:address'],
    text('A postal address.', 'Eine Postadresse.', 'Un indirizzo postale.', 'Une adresse postale.', 'Una dirección postal.'),
  ),
  term(
    'addressLine',
    'correspondence',
    ['tei:addrLine'],
    text(
      'One line of an address.',
      'Eine Zeile einer Adresse.',
      'Una riga di un indirizzo.',
      'Une ligne d’adresse.',
      'Una línea de una dirección.',
    ),
  ),
  term(
    'sent',
    'correspondence',
    ['tei:correspAction[@type="sent"]'],
    text(
      'Sending of a letter: who, where & when.',
      'Versand eines Briefes: wer, wo & wann.',
      'Invio di una lettera: chi, dove & quando.',
      'Envoi d’une lettre : qui, où & quand.',
      'Envío de una carta: quién, dónde & cuándo.',
    ),
    [DATE, NOT_BEFORE, NOT_AFTER],
  ),
  term(
    'received',
    'correspondence',
    ['tei:correspAction[@type="received"]'],
    text(
      'Receipt of a letter: who, where & when.',
      'Empfang eines Briefes: wer, wo & wann.',
      'Ricezione di una lettera: chi, dove & quando.',
      'Réception d’une lettre : qui, où & quand.',
      'Recepción de una carta: quién, dónde & cuándo.',
    ),
    [DATE, NOT_BEFORE, NOT_AFTER],
  ),
];

const EDITORIAL: readonly VocabularyTerm[] = [
  term(
    'addition',
    'editorial',
    ['tei:add', 'atag:additionLaterHand', 'atag:nonLinear'],
    text(
      'Text added in the source, e.g. between the lines.',
      'In der Quelle ergänzter Text, z. B. zwischen den Zeilen.',
      'Testo aggiunto nella fonte, ad es. tra le righe.',
      'Texte ajouté dans la source, p. ex. entre les lignes.',
      'Texto añadido en la fuente, p. ej. entre líneas.',
    ),
    [POSITION, HAND],
  ),
  term(
    'deletion',
    'editorial',
    ['tei:del', 'atag:deleted'],
    text(
      'Text deleted in the source.',
      'In der Quelle getilgter Text.',
      'Testo cancellato nella fonte.',
      'Texte supprimé dans la source.',
      'Texto suprimido en la fuente.',
    ),
    [METHOD],
  ),
  term(
    'substitution',
    'editorial',
    ['tei:subst', 'atag:correction'],
    text(
      'Text the writer replaced, e.g. by overwriting.',
      'Vom Schreiber ersetzter Text, z. B. überschrieben.',
      'Testo sostituito da chi scrive, ad es. sovrascritto.',
      'Texte remplacé par le scripteur, p. ex. surchargé.',
      'Texto sustituido por quien escribe, p. ej. sobrescrito.',
    ),
    [METHOD, ORIGINAL_TEXT],
  ),
  term(
    'apparentError',
    'editorial',
    ['tei:sic', 'tei:corr', 'atag:sic'],
    text(
      'An apparent error in the source (sic) & its correction.',
      'Ein vermeintlicher Fehler der Quelle (sic) & seine Korrektur.',
      'Un errore apparente della fonte (sic) & la sua correzione.',
      'Une erreur apparente de la source (sic) & sa correction.',
      'Un error aparente de la fuente (sic) & su corrección.',
    ),
    [CORRECTION, CERTAINTY],
  ),
  term(
    'normalisation',
    'editorial',
    ['tei:orig', 'tei:reg'],
    text(
      'Original spelling with a normalised form.',
      'Originalschreibung mit normalisierter Form.',
      'Grafia originale con forma normalizzata.',
      'Graphie originale avec forme normalisée.',
      'Grafía original con forma normalizada.',
    ),
    [NORMALISED_FORM],
  ),
  term(
    'abbreviation',
    'editorial',
    ['tei:abbr', 'tei:expan', 'tei:ex', 'tei:am', 'atag:expansion'],
    text(
      'An abbreviation & its expansion.',
      'Eine Abkürzung & ihre Auflösung.',
      'Un’abbreviazione & il suo scioglimento.',
      'Une abréviation & sa forme développée.',
      'Una abreviatura & su desarrollo.',
    ),
    [EXPANSION],
  ),
  term(
    'suppliedText',
    'editorial',
    ['tei:supplied'],
    text(
      'Text supplied by the editors.',
      'Editorisch ergänzter Text.',
      'Testo integrato dagli editori.',
      'Texte restitué par les éditeurs.',
      'Texto suplido por los editores.',
    ),
    [REASON, CERTAINTY],
  ),
  term(
    'superfluousText',
    'editorial',
    ['tei:surplus', 'atag:repeated'],
    text(
      'Superfluous text, e.g. an accidental repetition.',
      'Überflüssiger Text, z. B. eine versehentliche Wiederholung.',
      'Testo superfluo, ad es. una ripetizione involontaria.',
      'Texte superflu, p. ex. une répétition involontaire.',
      'Texto superfluo, p. ej. una repetición involuntaria.',
    ),
    [REASON],
  ),
  term(
    'gap',
    'editorial',
    ['tei:gap', 'atag:gap'],
    text(
      'Text omitted or missing in the source.',
      'Ausgelassener oder fehlender Text.',
      'Testo omesso o mancante.',
      'Texte omis ou manquant.',
      'Texto omitido o ausente.',
    ),
    [REASON, EXTENT, UNIT],
  ),
  term(
    'unclearReading',
    'editorial',
    ['tei:unclear', 'atag:unclear'],
    text(
      'A passage that is hard to read.',
      'Eine schwer lesbare Stelle.',
      'Un passo di difficile lettura.',
      'Un passage difficile à lire.',
      'Un pasaje difícil de leer.',
    ),
    [REASON, CERTAINTY],
  ),
  term(
    'damage',
    'editorial',
    ['tei:damage'],
    text(
      'Damage to the text carrier.',
      'Eine Beschädigung des Textträgers.',
      'Un danno al supporto.',
      'Un dommage au support.',
      'Un daño en el soporte.',
    ),
    [CAUSE],
  ),
  term(
    'restoration',
    'editorial',
    ['tei:restore'],
    text(
      'Deleted text the writer restored.',
      'Vom Schreiber wiederhergestellter Text.',
      'Testo cancellato e poi ripristinato.',
      'Texte supprimé puis rétabli.',
      'Texto suprimido y luego restituido.',
    ),
  ),
  term(
    'retracing',
    'editorial',
    ['tei:retrace'],
    text(
      'Writing traced over again.',
      'Nachgezogene Schrift.',
      'Scrittura ripassata.',
      'Écriture repassée.',
      'Escritura repasada.',
    ),
  ),
  term(
    'handChange',
    'editorial',
    ['tei:handShift'],
    text(
      'A change of writer or writing tool.',
      'Ein Wechsel von Hand oder Schreibmittel.',
      'Un cambio di mano o di strumento.',
      'Un changement de main ou d’outil.',
      'Un cambio de mano o de instrumento.',
    ),
    [HAND],
  ),
  term(
    'metamark',
    'editorial',
    ['tei:metamark'],
    text(
      'A mark that guides reading, e.g. an insertion sign.',
      'Ein Zeichen zur Leseführung, z. B. Einfügungszeichen.',
      'Un segno che guida la lettura, ad es. d’inserimento.',
      'Un signe de lecture, p. ex. signe d’insertion.',
      'Un signo de lectura, p. ej. de inserción.',
    ),
    [FUNCTION],
  ),
  term(
    'transposition',
    'editorial',
    ['tei:transpose', 'atag:transposition'],
    text(
      'Text the writer moved elsewhere.',
      'Vom Schreiber umgestellter Text.',
      'Testo spostato da chi scrive.',
      'Texte déplacé par le scripteur.',
      'Texto desplazado por quien escribe.',
    ),
  ),
  term(
    'variantReading',
    'editorial',
    ['tei:app', 'tei:rdg'],
    text(
      'A variant in another witness.',
      'Eine Variante in einem anderen Textzeugen.',
      'Una variante in un altro testimone.',
      'Une variante dans un autre témoin.',
      'Una variante en otro testimonio.',
    ),
    [READING, WITNESS],
  ),
];

const LAYOUT: readonly VocabularyTerm[] = [
  term(
    'highlighted',
    'layout',
    ['tei:hi', 'tei:emph', 'atag:emphasised'],
    text(
      'Highlighted or emphasised text, e.g. underlined.',
      'Hervorgehobener oder betonter Text, z. B. unterstrichen.',
      'Testo evidenziato o enfatizzato, ad es. sottolineato.',
      'Texte mis en relief ou accentué, p. ex. souligné.',
      'Texto resaltado o enfatizado, p. ej. subrayado.',
    ),
    [RENDITION],
  ),
  term(
    'glyph',
    'layout',
    ['tei:g'],
    text(
      'A special character or glyph.',
      'Ein Sonderzeichen oder eine Glyphe.',
      'Un carattere speciale o un glifo.',
      'Un caractère spécial ou un glyphe.',
      'Un carácter especial o un glifo.',
    ),
    [GLYPH_REFERENCE],
  ),
  term(
    'lineBreak',
    'layout',
    ['tei:lb', 'atag:lineBreak'],
    text(
      'Position where a new line starts.',
      'Stelle, an der eine neue Zeile beginnt.',
      'Punto in cui inizia una nuova riga.',
      'Endroit où commence une nouvelle ligne.',
      'Punto donde empieza una línea nueva.',
    ),
    [BREAKS_WORD],
  ),
  term(
    'pageBreak',
    'layout',
    ['tei:pb'],
    text(
      'Position where a new page starts.',
      'Stelle, an der eine neue Seite beginnt.',
      'Punto in cui inizia una nuova pagina.',
      'Endroit où commence une nouvelle page.',
      'Punto donde empieza una página nueva.',
    ),
    [PAGE, FACSIMILE, BREAKS_WORD],
  ),
  term(
    'columnBreak',
    'layout',
    ['tei:cb'],
    text(
      'Position where a new column starts.',
      'Stelle, an der eine neue Spalte beginnt.',
      'Punto in cui inizia una nuova colonna.',
      'Endroit où commence une nouvelle colonne.',
      'Punto donde empieza una columna nueva.',
    ),
    [NUMBER],
  ),
  term(
    'manuscriptLine',
    'layout',
    ['atag:line'],
    text(
      'A whole line of the manuscript as a span.',
      'Eine ganze Zeile der Handschrift als Bereich.',
      'Un’intera riga del manoscritto come intervallo.',
      'Une ligne entière du manuscrit comme étendue.',
      'Una línea completa del manuscrito como tramo.',
    ),
    [PAGE, FACSIMILE],
  ),
  term(
    'formeWork',
    'layout',
    ['tei:fw'],
    text(
      'Running heads, page numbers, catchwords or signatures.',
      'Kolumnentitel, Seitenzahlen, Kustoden oder Bogensignaturen.',
      'Titoli correnti, numeri di pagina, richiami o segnature.',
      'Titres courants, numéros de page, réclames ou signatures.',
      'Títulos corrientes, números de página, reclamos o signaturas.',
    ),
    [FURNITURE_KIND],
  ),
  term(
    'blankSpace',
    'layout',
    ['tei:space'],
    text(
      'Space deliberately left empty.',
      'Bewusst frei gelassener Raum.',
      'Spazio lasciato vuoto.',
      'Espace laissé vide.',
      'Espacio dejado en blanco.',
    ),
    [EXTENT, UNIT],
  ),
];

const ENTITIES: readonly VocabularyTerm[] = [
  term(
    'person',
    'entities',
    ['tei:persName', 'atag:person', 'cidoc:E21_Person'],
    text(
      'Mention of a person.',
      'Nennung einer Person.',
      'Menzione di una persona.',
      'Mention d’une personne.',
      'Mención de una persona.',
    ),
  ),
  term(
    'place',
    'entities',
    ['tei:placeName', 'atag:place', 'cidoc:E53_Place'],
    text('Mention of a place.', 'Nennung eines Ortes.', 'Menzione di un luogo.', 'Mention d’un lieu.', 'Mención de un lugar.'),
  ),
  term(
    'organisation',
    'entities',
    ['tei:orgName', 'atag:organisation', 'cidoc:E74_Group'],
    text(
      'Mention of an organisation or group.',
      'Nennung einer Organisation oder Gruppe.',
      'Menzione di un’organizzazione o gruppo.',
      'Mention d’une organisation ou d’un groupe.',
      'Mención de una organización o grupo.',
    ),
  ),
  term(
    'event',
    'entities',
    ['atag:event', 'cidoc:E5_Event'],
    text(
      'Mention of an event.',
      'Nennung eines Ereignisses.',
      'Menzione di un evento.',
      'Mention d’un événement.',
      'Mención de un evento.',
    ),
  ),
  term(
    'concept',
    'entities',
    ['tei:term', 'atag:concept', 'cidoc:E55_Type'],
    text(
      'A term or concept.',
      'Ein Begriff oder Konzept.',
      'Un termine o concetto.',
      'Un terme ou concept.',
      'Un término o concepto.',
    ),
  ),
  term(
    'object',
    'entities',
    ['tei:objectName', 'cidoc:E19_Physical_Object'],
    text(
      'Mention of a physical object.',
      'Nennung eines Gegenstands.',
      'Menzione di un oggetto.',
      'Mention d’un objet.',
      'Mención de un objeto.',
    ),
  ),
  term(
    'document',
    'entities',
    ['cidoc:E31_Document'],
    text(
      'Mention of an archival document, e.g. a deed.',
      'Nennung eines Archivdokuments, z. B. einer Urkunde.',
      'Menzione di un documento d’archivio, ad es. un atto.',
      'Mention d’un document d’archives, p. ex. un acte.',
      'Mención de un documento de archivo, p. ej. una escritura.',
    ),
  ),
  term(
    'material',
    'entities',
    ['cidoc:E57_Material'],
    text(
      'A material, e.g. parchment or silver.',
      'Ein Material, z. B. Pergament oder Silber.',
      'Un materiale, ad es. pergamena o argento.',
      'Un matériau, p. ex. parchemin ou argent.',
      'Un material, p. ej. pergamino o plata.',
    ),
  ),
  term(
    'language',
    'entities',
    ['cidoc:E56_Language'],
    text(
      'Mention of a language.',
      'Nennung einer Sprache.',
      'Menzione di una lingua.',
      'Mention d’une langue.',
      'Mención de una lengua.',
    ),
  ),
  term(
    'role',
    'entities',
    ['tei:roleName'],
    text(
      'A role, title or occupation, e.g. bishop.',
      'Eine Rolle, ein Titel oder Beruf, z. B. Bischof.',
      'Un ruolo, titolo o mestiere, ad es. vescovo.',
      'Un rôle, titre ou métier, p. ex. évêque.',
      'Un rol, título u oficio, p. ej. obispo.',
    ),
  ),
  term(
    'indirectMention',
    'entities',
    ['tei:rs'],
    text(
      'An indirect mention, e.g. “my brother”.',
      'Eine indirekte Nennung, z. B. „mein Bruder“.',
      'Una menzione indiretta, ad es. “mio fratello”.',
      'Une mention indirecte, p. ex. « mon frère ».',
      'Una mención indirecta, p. ej. «mi hermano».',
    ),
  ),
  term(
    'date',
    'entities',
    ['tei:date', 'cidoc:E52_Time-Span'],
    text(
      'A date or period.',
      'Ein Datum oder Zeitraum.',
      'Una data o un periodo.',
      'Une date ou une période.',
      'Una fecha o un periodo.',
    ),
    [DATE, NOT_BEFORE, NOT_AFTER],
  ),
  term(
    'time',
    'entities',
    ['tei:time'],
    text('A time of day.', 'Eine Uhrzeit.', 'Un’ora del giorno.', 'Une heure.', 'Una hora del día.'),
    [TIME],
  ),
  term('number', 'entities', ['tei:num'], text('A number.', 'Eine Zahl.', 'Un numero.', 'Un nombre.', 'Un número.'), [VALUE]),
  term(
    'measurement',
    'entities',
    ['tei:measure'],
    text(
      'A quantity with a unit, e.g. 3 ells.',
      'Eine Menge mit Einheit, z. B. 3 Ellen.',
      'Una quantità con unità, ad es. 3 braccia.',
      'Une quantité avec unité, p. ex. 3 aunes.',
      'Una cantidad con unidad, p. ej. 3 varas.',
    ),
    [QUANTITY, MEASURE_UNIT],
  ),
  term(
    'alternativeName',
    'entities',
    ['cidoc:E41_Appellation'],
    text(
      'Another name for a register entry.',
      'Ein weiterer Name eines Registereintrags.',
      'Un altro nome di una voce del registro.',
      'Un autre nom d’une entrée d’index.',
      'Otro nombre de una entrada del registro.',
    ),
    [NAME],
  ),
  term(
    'authorityRecord',
    'entities',
    ['tei:idno', 'cidoc:E42_Identifier'],
    text(
      'Link to an authority file, e.g. GND.',
      'Verknüpfung mit einer Normdatei, z. B. GND.',
      'Collegamento a un file d’autorità, ad es. GND.',
      'Lien vers un référentiel, p. ex. GND.',
      'Enlace a un registro de autoridad, p. ej. GND.',
    ),
    [IDENTIFIER, AUTHORITY, AUTHORITY_URL],
  ),
];

const REFERENCES: readonly VocabularyTerm[] = [
  term(
    'crossReference',
    'references',
    ['tei:ref', 'tei:ptr'],
    text(
      'A reference to another passage or resource.',
      'Ein Verweis auf eine andere Stelle oder Ressource.',
      'Un rimando a un altro passo o risorsa.',
      'Un renvoi à un autre passage ou une ressource.',
      'Una remisión a otro pasaje o recurso.',
    ),
    [TARGET],
  ),
  term(
    'bibliographicReference',
    'references',
    ['tei:bibl', 'atag:literatureReference', 'atag:selfReference'],
    text(
      'A reference to a work or literature.',
      'Ein Verweis auf ein Werk oder Literatur.',
      'Un riferimento a un’opera o alla letteratura.',
      'Une référence à une œuvre ou à la littérature.',
      'Una referencia a una obra o bibliografía.',
    ),
  ),
  term(
    'bibleReference',
    'references',
    ['atag:biblePassage'],
    text(
      'A biblical quotation or allusion.',
      'Ein Bibelzitat oder eine Anspielung.',
      'Una citazione o allusione biblica.',
      'Une citation ou allusion biblique.',
      'Una cita o alusión bíblica.',
    ),
  ),
  term(
    'workTitle',
    'references',
    ['tei:title'],
    text(
      'The title of a work.',
      'Der Titel eines Werks.',
      'Il titolo di un’opera.',
      'Le titre d’une œuvre.',
      'El título de una obra.',
    ),
  ),
  term(
    'quotation',
    'references',
    ['tei:quote', 'tei:cit'],
    text(
      'A quotation from another text.',
      'Ein Zitat aus einem anderen Text.',
      'Una citazione da un altro testo.',
      'Une citation d’un autre texte.',
      'Una cita de otro texto.',
    ),
  ),
  term(
    'directSpeech',
    'references',
    ['tei:q'],
    text(
      'Direct speech or quoted words.',
      'Direkte Rede oder angeführte Worte.',
      'Discorso diretto o parole citate.',
      'Discours direct ou paroles citées.',
      'Estilo directo o palabras citadas.',
    ),
  ),
  term(
    'note',
    'references',
    ['tei:note'],
    text(
      'A note in the source.',
      'Eine Anmerkung in der Quelle.',
      'Una nota nella fonte.',
      'Une note dans la source.',
      'Una nota en la fuente.',
    ),
    [POSITION, HAND],
  ),
  term(
    'editorialComment',
    'references',
    ['atag:commentary'],
    text(
      'An editorial comment on a passage.',
      'Ein Stellenkommentar der Edition.',
      'Un commento editoriale a un passo.',
      'Un commentaire éditorial sur un passage.',
      'Un comentario editorial a un pasaje.',
    ),
  ),
];

const LANGUAGE_TERMS: readonly VocabularyTerm[] = [
  term(
    'foreignLanguage',
    'language',
    ['tei:foreign'],
    text(
      'Text in another language.',
      'Text in einer anderen Sprache.',
      'Testo in un’altra lingua.',
      'Texte dans une autre langue.',
      'Texto en otra lengua.',
    ),
    [LANGUAGE],
  ),
  term('word', 'language', ['tei:w'], text('A word.', 'Ein Wort.', 'Una parola.', 'Un mot.', 'Una palabra.'), [LEMMA]),
  term('sentence', 'language', ['tei:s'], text('A sentence.', 'Ein Satz.', 'Una frase.', 'Une phrase.', 'Una oración.')),
  term('phrase', 'language', ['tei:phr'], text('A phrase.', 'Eine Wortgruppe.', 'Un sintagma.', 'Un syntagme.', 'Un sintagma.')),
  term(
    'punctuation',
    'language',
    ['tei:pc'],
    text(
      'A punctuation mark.',
      'Ein Satzzeichen.',
      'Un segno di punteggiatura.',
      'Un signe de ponctuation.',
      'Un signo de puntuación.',
    ),
  ),
  term(
    'gloss',
    'language',
    ['tei:gloss'],
    text(
      'An explanation of a word or phrase.',
      'Eine Worterklärung.',
      'Una spiegazione di una parola.',
      'Une explication d’un mot.',
      'Una explicación de una palabra.',
    ),
  ),
  term(
    'imagery',
    'language',
    ['atag:imagery'],
    text(
      'Figurative language or imagery.',
      'Bildhafte Sprache.',
      'Linguaggio figurato.',
      'Langage figuré.',
      'Lenguaje figurado.',
    ),
  ),
];

const IMAGES: readonly VocabularyTerm[] = [
  term(
    'figure',
    'images',
    ['tei:figure'],
    text(
      'An illustration or drawing.',
      'Eine Abbildung oder Zeichnung.',
      'Un’illustrazione o un disegno.',
      'Une illustration ou un dessin.',
      'Una ilustración o un dibujo.',
    ),
  ),
  term('seal', 'images', ['tei:seal'], text('A seal.', 'Ein Siegel.', 'Un sigillo.', 'Un sceau.', 'Un sello de lacre.')),
  term(
    'stamp',
    'images',
    ['tei:stamp'],
    text(
      'A stamp or postmark.',
      'Ein Stempel oder Poststempel.',
      'Un timbro o timbro postale.',
      'Un tampon ou cachet postal.',
      'Un tampón o matasellos.',
    ),
  ),
  term(
    'watermark',
    'images',
    ['tei:watermark'],
    text(
      'A watermark in the paper.',
      'Ein Wasserzeichen im Papier.',
      'Una filigrana nella carta.',
      'Un filigrane dans le papier.',
      'Una filigrana en el papel.',
    ),
  ),
  term(
    'imageRegion',
    'images',
    ['tei:zone', 'tei:surface'],
    text(
      'A region of a page image.',
      'Ein Bereich eines Seitenbilds.',
      'Una zona dell’immagine di pagina.',
      'Une zone de l’image de page.',
      'Una zona de la imagen de página.',
    ),
  ),
];

/** Nori's own annotation vocabulary: readable names for stand-off annotations, mapped to TEI, ATAG and CIDOC CRM. */
export const VOCABULARY_TERMS: readonly VocabularyTerm[] = [
  ...STRUCTURE,
  ...CORRESPONDENCE,
  ...EDITORIAL,
  ...LAYOUT,
  ...ENTITIES,
  ...REFERENCES,
  ...LANGUAGE_TERMS,
  ...IMAGES,
];

/** Names used by earlier Nori versions that no source term covers. */
const LEGACY_TYPES: Readonly<Record<string, string>> = { group: 'organisation', headerFooter: 'formeWork' };

const ALIASES: ReadonlyMap<string, string> = new Map([
  ...Object.entries(LEGACY_TYPES),
  ...VOCABULARY_TERMS.flatMap((entry: VocabularyTerm): [string, string][] =>
    entry.sources.map((source: VocabularySource): [string, string] => [source.term, entry.type]),
  ),
]);

/** Maps source terms and earlier Nori names to the current vocabulary type. */
export function canonicalAnnotationType(type: string): string {
  return ALIASES.get(type) ?? type;
}
