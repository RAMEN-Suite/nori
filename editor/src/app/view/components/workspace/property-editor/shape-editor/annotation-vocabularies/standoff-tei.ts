import { type LocalizedText } from './annotation-vocabularies';

/** Curated text spans and zero-width positions, not XML containers or entity records. */
export const STANDOFF_TEI: Readonly<
  Record<
    string,
    {
      readonly category:
        'structure' | 'editorial' | 'entities' | 'references' | 'language' | 'layout' | 'correspondence' | 'images';
      readonly descriptions: LocalizedText;
    }
  >
> = {
  figure: {
    category: 'images',
    descriptions: { en: 'An illustration or figure.', de: 'Eine Abbildung oder Illustration.', it: 'Un’illustrazione o figura.' },
  },
  seal: {
    category: 'images',
    descriptions: { en: 'A seal on the source.', de: 'Ein Siegel an der Quelle.', it: 'Un sigillo sulla fonte.' },
  },
  stamp: {
    category: 'images',
    descriptions: { en: 'A stamp on the source.', de: 'Ein Stempel auf der Quelle.', it: 'Un timbro sulla fonte.' },
  },
  watermark: {
    category: 'images',
    descriptions: { en: 'A watermark in the paper.', de: 'Ein Wasserzeichen im Papier.', it: 'Una filigrana nella carta.' },
  },
  opener: {
    category: 'correspondence',
    descriptions: { en: 'The opening of a letter.', de: 'Der Anfang eines Briefes.', it: 'L’apertura di una lettera.' },
  },
  closer: {
    category: 'correspondence',
    descriptions: { en: 'The closing of a letter.', de: 'Der Schluss eines Briefes.', it: 'La chiusura di una lettera.' },
  },
  postscript: {
    category: 'correspondence',
    descriptions: { en: 'A postscript to a letter.', de: 'Eine Nachschrift zum Brief.', it: 'Un poscritto a una lettera.' },
  },
  address: {
    category: 'correspondence',
    descriptions: { en: 'A postal address.', de: 'Eine Postadresse.', it: 'Un indirizzo postale.' },
  },
  addrLine: {
    category: 'correspondence',
    descriptions: {
      en: 'One line of a postal address.',
      de: 'Eine Zeile einer Postadresse.',
      it: 'Una riga di un indirizzo postale.',
    },
  },
  g: {
    category: 'layout',
    descriptions: {
      en: 'A special character or glyph.',
      de: 'Ein besonderes Schriftzeichen oder eine Glyphe.',
      it: 'Un carattere particolare o un glifo.',
    },
  },
  p: { category: 'structure', descriptions: { en: 'A paragraph.', de: 'Ein Absatz.', it: 'Un paragrafo.' } },
  head: { category: 'structure', descriptions: { en: 'A heading.', de: 'Eine Überschrift.', it: 'Un titolo.' } },
  div: {
    category: 'structure',
    descriptions: { en: 'A section of the text.', de: 'Ein Textabschnitt.', it: 'Una sezione del testo.' },
  },
  ab: { category: 'structure', descriptions: { en: 'A block of text.', de: 'Ein Textblock.', it: 'Un blocco di testo.' } },
  list: { category: 'structure', descriptions: { en: 'A list.', de: 'Eine Liste.', it: 'Un elenco.' } },
  item: {
    category: 'structure',
    descriptions: { en: 'An item in a list.', de: 'Ein Listeneintrag.', it: 'Una voce di elenco.' },
  },
  label: {
    category: 'structure',
    descriptions: {
      en: 'A label or list marker.',
      de: 'Eine Beschriftung oder Listenmarkierung.',
      it: 'Un’etichetta o indicatore di elenco.',
    },
  },
  table: { category: 'structure', descriptions: { en: 'A table.', de: 'Eine Tabelle.', it: 'Una tabella.' } },
  row: { category: 'structure', descriptions: { en: 'A table row.', de: 'Eine Tabellenzeile.', it: 'Una riga di tabella.' } },
  cell: { category: 'structure', descriptions: { en: 'A table cell.', de: 'Eine Tabellenzelle.', it: 'Una cella di tabella.' } },
  l: { category: 'structure', descriptions: { en: 'A line of verse.', de: 'Eine Verszeile.', it: 'Un verso.' } },
  lg: {
    category: 'structure',
    descriptions: { en: 'A group of verse lines.', de: 'Eine Strophe oder Versgruppe.', it: 'Una strofa o gruppo di versi.' },
  },
  sp: { category: 'structure', descriptions: { en: 'A speaker’s turn.', de: 'Ein Redebeitrag.', it: 'Una battuta.' } },
  speaker: {
    category: 'structure',
    descriptions: { en: 'The name of a speaker.', de: 'Die Bezeichnung der sprechenden Person.', it: 'Il nome di chi parla.' },
  },
  stage: {
    category: 'structure',
    descriptions: { en: 'A stage direction.', de: 'Eine Regieanweisung.', it: 'Una didascalia scenica.' },
  },
  salute: {
    category: 'correspondence',
    descriptions: { en: 'A greeting in a letter.', de: 'Eine Grußformel im Brief.', it: 'Una formula di saluto.' },
  },
  signed: { category: 'correspondence', descriptions: { en: 'A signature.', de: 'Eine Unterschrift.', it: 'Una firma.' } },
  dateline: {
    category: 'correspondence',
    descriptions: { en: 'A letter’s date and place.', de: 'Ort und Datum eines Briefes.', it: 'Luogo e data di una lettera.' },
  },
  add: {
    category: 'editorial',
    descriptions: { en: 'Text added in the source.', de: 'In der Quelle hinzugefügter Text.', it: 'Testo aggiunto nella fonte.' },
  },
  del: {
    category: 'editorial',
    descriptions: { en: 'Text crossed out or deleted.', de: 'Gestrichener oder gelöschter Text.', it: 'Testo cancellato.' },
  },
  subst: {
    category: 'editorial',
    descriptions: {
      en: 'Text replaced in the source.',
      de: 'In der Quelle ersetzter Text.',
      it: 'Testo sostituito nella fonte.',
    },
  },
  sic: {
    category: 'editorial',
    descriptions: {
      en: 'An apparent error in the source.',
      de: 'Ein vermuteter Fehler in der Quelle.',
      it: 'Un possibile errore nella fonte.',
    },
  },
  corr: {
    category: 'editorial',
    descriptions: { en: 'An editor’s correction.', de: 'Eine editorische Korrektur.', it: 'Una correzione editoriale.' },
  },
  orig: {
    category: 'editorial',
    descriptions: { en: 'The original spelling.', de: 'Die ursprüngliche Schreibweise.', it: 'La grafia originale.' },
  },
  reg: {
    category: 'editorial',
    descriptions: { en: 'A normalised spelling.', de: 'Eine vereinheitlichte Schreibweise.', it: 'Una grafia normalizzata.' },
  },
  abbr: { category: 'editorial', descriptions: { en: 'An abbreviation.', de: 'Eine Abkürzung.', it: 'Un’abbreviazione.' } },
  expan: {
    category: 'editorial',
    descriptions: { en: 'An abbreviation written out.', de: 'Eine aufgelöste Abkürzung.', it: 'Un’abbreviazione sciolta.' },
  },
  supplied: {
    category: 'editorial',
    descriptions: {
      en: 'Missing text supplied by an editor.',
      de: 'Editorisch ergänzter Text.',
      it: 'Testo integrato dall’editore.',
    },
  },
  surplus: {
    category: 'editorial',
    descriptions: { en: 'Text considered unnecessary.', de: 'Als überflüssig bewerteter Text.', it: 'Testo ritenuto superfluo.' },
  },
  gap: {
    category: 'editorial',
    descriptions: { en: 'Missing or omitted text.', de: 'Fehlender oder ausgelassener Text.', it: 'Testo mancante o omesso.' },
  },
  unclear: {
    category: 'editorial',
    descriptions: { en: 'Text that is hard to read.', de: 'Schwer lesbarer Text.', it: 'Testo di lettura incerta.' },
  },
  damage: {
    category: 'editorial',
    descriptions: { en: 'Damage affecting the text.', de: 'Beschädigung im Textbereich.', it: 'Danno che interessa il testo.' },
  },
  restore: {
    category: 'editorial',
    descriptions: {
      en: 'Deleted text restored in the source.',
      de: 'In der Quelle wiederhergestellter Text.',
      it: 'Testo cancellato e poi ripristinato.',
    },
  },
  retrace: {
    category: 'editorial',
    descriptions: { en: 'Writing traced over again.', de: 'Nachgezogene Schrift.', it: 'Scrittura ripassata.' },
  },
  handShift: {
    category: 'editorial',
    descriptions: { en: 'A change of handwriting.', de: 'Ein Wechsel der schreibenden Hand.', it: 'Un cambio di mano.' },
  },
  metamark: {
    category: 'editorial',
    descriptions: {
      en: 'A mark guiding a correction or insertion.',
      de: 'Ein Zeichen für eine Korrektur oder Einfügung.',
      it: 'Un segno di correzione o inserimento.',
    },
  },
  persName: {
    category: 'entities',
    descriptions: { en: 'Mention of a person.', de: 'Nennung einer Person.', it: 'Menzione di una persona.' },
  },
  placeName: {
    category: 'entities',
    descriptions: { en: 'Mention of a place.', de: 'Nennung eines Ortes.', it: 'Menzione di un luogo.' },
  },
  orgName: {
    category: 'entities',
    descriptions: { en: 'Mention of an organisation.', de: 'Nennung einer Organisation.', it: 'Menzione di un’organizzazione.' },
  },
  name: { category: 'entities', descriptions: { en: 'A proper name.', de: 'Ein Eigenname.', it: 'Un nome proprio.' } },

  term: {
    category: 'entities',
    descriptions: { en: 'A specialist term.', de: 'Ein Fachbegriff.', it: 'Un termine specialistico.' },
  },
  date: {
    category: 'entities',
    descriptions: { en: 'A date or period.', de: 'Ein Datum oder Zeitraum.', it: 'Una data o un periodo.' },
  },
  time: { category: 'entities', descriptions: { en: 'A time of day.', de: 'Eine Uhrzeit.', it: 'Un’ora del giorno.' } },
  num: { category: 'entities', descriptions: { en: 'A number.', de: 'Eine Zahl.', it: 'Un numero.' } },
  measure: {
    category: 'entities',
    descriptions: {
      en: 'A quantity with a unit.',
      de: 'Eine Mengenangabe mit Einheit.',
      it: 'Una quantità con unità di misura.',
    },
  },
  ref: {
    category: 'references',
    descriptions: {
      en: 'A reference to another passage or resource.',
      de: 'Ein Verweis auf eine Textstelle oder Ressource.',
      it: 'Un rimando a un passo o una risorsa.',
    },
  },
  bibl: {
    category: 'references',
    descriptions: { en: 'A bibliographic reference.', de: 'Eine Literaturangabe.', it: 'Un riferimento bibliografico.' },
  },
  quote: { category: 'references', descriptions: { en: 'A quotation.', de: 'Ein Zitat.', it: 'Una citazione.' } },
  q: {
    category: 'references',
    descriptions: {
      en: 'Quoted words or direct speech.',
      de: 'Zitierte Worte oder direkte Rede.',
      it: 'Parole citate o discorso diretto.',
    },
  },
  cit: {
    category: 'references',
    descriptions: {
      en: 'A quotation with its source.',
      de: 'Ein Zitat mit Quellenangabe.',
      it: 'Una citazione con la sua fonte.',
    },
  },
  note: { category: 'references', descriptions: { en: 'A note or comment.', de: 'Eine Anmerkung.', it: 'Una nota o commento.' } },
  foreign: {
    category: 'language',
    descriptions: { en: 'Text in another language.', de: 'Text in einer anderen Sprache.', it: 'Testo in un’altra lingua.' },
  },
  w: { category: 'language', descriptions: { en: 'A word.', de: 'Ein Wort.', it: 'Una parola.' } },
  s: { category: 'language', descriptions: { en: 'A sentence.', de: 'Ein Satz.', it: 'Una frase.' } },
  pc: {
    category: 'language',
    descriptions: { en: 'A punctuation mark.', de: 'Ein Satzzeichen.', it: 'Un segno di punteggiatura.' },
  },
  m: {
    category: 'language',
    descriptions: {
      en: 'A meaningful part of a word.',
      de: 'Ein bedeutungstragender Wortteil.',
      it: 'Una parte significativa di parola.',
    },
  },
  phr: { category: 'language', descriptions: { en: 'A phrase.', de: 'Eine Wortgruppe.', it: 'Un sintagma.' } },
  mentioned: {
    category: 'language',
    descriptions: {
      en: 'A word discussed as a word.',
      de: 'Ein sprachlich besprochenes Wort.',
      it: 'Una parola citata come parola.',
    },
  },
  gloss: {
    category: 'language',
    descriptions: {
      en: 'An explanation of a word or phrase.',
      de: 'Eine Wort- oder Begriffserklärung.',
      it: 'Una spiegazione di una parola o espressione.',
    },
  },
  hi: {
    category: 'layout',
    descriptions: {
      en: 'Highlighted or distinctively styled text.',
      de: 'Hervorgehobener oder anders gestalteter Text.',
      it: 'Testo evidenziato o con uno stile particolare.',
    },
  },
  emph: {
    category: 'layout',
    descriptions: {
      en: 'Text emphasised for meaning.',
      de: 'Inhaltlich betonter Text.',
      it: 'Testo messo in risalto per il significato.',
    },
  },
  lb: { category: 'layout', descriptions: { en: 'A line break.', de: 'Ein Zeilenumbruch.', it: 'Un’interruzione di riga.' } },
  pb: { category: 'layout', descriptions: { en: 'A page break.', de: 'Ein Seitenumbruch.', it: 'Un cambio di pagina.' } },
  cb: { category: 'layout', descriptions: { en: 'A column break.', de: 'Ein Spaltenumbruch.', it: 'Un cambio di colonna.' } },
  fw: {
    category: 'layout',
    descriptions: {
      en: 'A running title, page number or similar text.',
      de: 'Kolumnentitel, Seitenzahl oder ähnlicher Text.',
      it: 'Un titolo corrente, numero di pagina o testo simile.',
    },
  },
  space: {
    category: 'layout',
    descriptions: { en: 'An empty space in the source.', de: 'Ein Leerraum in der Quelle.', it: 'Uno spazio vuoto nella fonte.' },
  },
  milestone: {
    category: 'layout',
    descriptions: {
      en: 'A boundary such as a section break.',
      de: 'Eine Grenze, etwa zwischen Textabschnitten.',
      it: 'Un confine, ad esempio tra sezioni.',
    },
  },
};
