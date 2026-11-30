"""Build pinned vocabulary catalogs from TEI ODD and CIDOC RDFS (stdlib only).

Usage: python3 tools/generate-annotation-vocabularies.py /path/p5subset.xml /path/CIDOC_CRM_v7.1.3.rdfs
"""
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'editor/src/app/view/components/workspace/property-editor/shape-editor/annotation-vocabularies/catalogs'
TEI = '{http://www.tei-c.org/ns/1.0}'
LANG = '{http://www.w3.org/XML/1998/namespace}lang'
NS = {'t': TEI[1:-1]}

def text(element):
    return ' '.join(''.join(element.itertext()).split()) if element is not None else ''

def descriptions(element, tag='desc'):
    result = {}
    for child in element.findall(TEI + tag):
        lang = child.get(LANG, 'en')
        if lang in ('en', 'de', 'it'):
            result[lang] = text(child)
    return result

def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')

def make_tei(path):
    root = ET.parse(path).getroot()
    classes = {e.get('ident'): e for e in root.findall('.//t:classSpec', NS)}
    datatypes = {e.get('ident'): e for e in root.findall('.//t:dataSpec', NS)}
    definitions = {}

    def primitive_names(node, seen=frozenset()):
        names = set()
        for ref in node.findall('.//t:dataRef', NS):
            key = ref.get('key')
            if key in datatypes and key not in seen:
                names |= primitive_names(datatypes[key].find(TEI + 'content'), seen | {key})
            else:
                names.add(ref.get('name', key or 'string'))
        return names

    def attribute(owner, att):
        key = owner + '/' + att.get('ident')
        datatype = att.find(TEI + 'datatype')
        names = primitive_names(datatype) if datatype is not None else set()
        integers = {'integer', 'int', 'long', 'short', 'byte', 'nonNegativeInteger', 'positiveInteger', 'nonPositiveInteger', 'negativeInteger', 'unsignedInt', 'unsignedLong', 'unsignedShort', 'unsignedByte'}
        primitive = 'String'
        if names and names <= integers:
            primitive = 'Integer'
        elif names and names <= integers | {'double', 'float', 'decimal'}:
            primitive = 'Float'
        elif names == {'boolean'}:
            primitive = 'Boolean'
        maximum = datatype.get('maxOccurs', '1') if datatype is not None else '1'
        upper = -1 if maximum == 'unbounded' else int(maximum)
        if datatype is not None and datatype.find('.//' + TEI + 'list') is not None:
            upper = -1
        definitions[key] = {
            'name': att.get('ident'), 'typeId': primitive,
            'bounds': {'lowerBound': 1 if att.get('usage') == 'req' else 0, 'upperBound': upper},
            'descriptions': descriptions(att),
        }
        return key

    def attributes(spec, seen=frozenset()):
        ident = spec.get('ident')
        if ident in seen:
            return {}
        found = {}
        for membership in spec.findall('./t:classes/t:memberOf', NS):
            parent = classes.get(membership.get('key'))
            if parent is not None and parent.get('type') == 'atts':
                found.update(attributes(parent, seen | {ident}))
        for att in spec.findall('./t:attList//t:attDef', NS):
            if att.get('mode') == 'delete':
                found.pop(att.get('ident'), None)
            else:
                found[att.get('ident')] = attribute(ident, att)
        return found

    entries = []
    for spec in root.findall('.//t:elementSpec', NS):
        entries.append({
            'type': spec.get('ident'), 'module': spec.get('module', 'tei'),
            'descriptions': descriptions(spec),
            'properties': list(attributes(spec).values()),
        })
    entries.sort(key=lambda entry: entry['type'].casefold())
    write('tei-p5.json', {
        'version': '4.12.0', 'source': 'https://www.tei-c.org/Vault/P5/4.12.0/xml/tei/odd/p5subset.xml',
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'attributes': definitions, 'entries': entries,
    })
    licence = root.find('.//t:licence[@target="http://www.opensource.org/licenses/BSD-2-Clause"]', NS)
    (OUT / 'TEI-LICENSE.txt').write_text(text(licence) + '\n')
    print(f'TEI: {len(entries)} elements; {len(definitions)} distinct attribute definitions')

RDF = '{http://www.w3.org/1999/02/22-rdf-syntax-ns#}'
RDFS = '{http://www.w3.org/2000/01/rdf-schema#}'

def make_cidoc(path):
    root = ET.parse(path).getroot()
    def identifier(e):
        return e.get(RDF + 'about', '').rsplit('/', 1)[-1]
    classes = {identifier(e): e for e in root.findall(RDFS + 'Class') if identifier(e).startswith('E')}
    properties = {identifier(e): e for e in root.findall(RDF + 'Property') if identifier(e).startswith('P') and not identifier(e).split('_')[0].endswith('i')}
    def resources(element, tag):
        return [child.get(RDF + 'resource', '').rsplit('/', 1)[-1] for child in element.findall(RDFS + tag)]
    def ancestors(name, seen=frozenset()):
        if name in seen or name not in classes:
            return set()
        return {name} | set().union(*(ancestors(p, seen | {name}) for p in resources(classes[name], 'subClassOf')))
    def localized(e, tag):
        return {child.get(LANG, 'en'): text(child) for child in e.findall(RDFS + tag) if child.get(LANG, 'en') in ('en','de','it')}
    definitions = {}
    entries = []
    primitive_map = {'E62_String': 'String', 'E60_Number': 'Float', 'E61_Time_Primitive': 'String', 'E94_Space_Primitive': 'String', 'E95_Spacetime_Primitive': 'String'}
    for name, element in classes.items():
        parents = ancestors(name)
        scalar = []
        links = []
        for propname, prop in properties.items():
            if not parents.intersection(resources(prop, 'domain')):
                continue
            ranges = resources(prop, 'range')
            if len(ranges) == 1 and (ranges[0] in primitive_map or ranges[0].endswith('#Literal')):
                primitive = primitive_map.get(ranges[0], {'P90_has_value': 'Float', 'P57_has_number_of_parts': 'Integer'}.get(propname, 'String'))
                comment = localized(prop, 'comment')
                counts = re.search(r'\((\d+),([n\d]+):', comment.get('en', ''))
                bounds = {'lowerBound': int(counts[1]) if counts else 0, 'upperBound': (-1 if counts[2] == 'n' else int(counts[2])) if counts else -1}
                definitions[propname] = {'name': propname, 'typeId': primitive, 'bounds': bounds, 'descriptions': comment}
                scalar.append(propname)
            else:
                links.append({'name': propname, 'targets': ranges})
        entries.append({'type': name, 'module': 'cidoc', 'descriptions': localized(element, 'comment'), 'labels': localized(element, 'label'), 'properties': scalar, 'relationships': links})
    entries.sort(key=lambda e: int(e['type'].split('_')[0][1:]))
    write('cidoc-crm.json', {'version': '7.1.3', 'source': 'https://cidoc-crm.org/rdfs/7.1.3/CIDOC_CRM_v7.1.3.rdfs', 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'attributes': definitions, 'entries': entries})
    print(f'CIDOC: {len(entries)} classes; {len(properties)} direct properties; {len(definitions)} scalar properties')

if __name__ == '__main__':
    make_tei(Path(sys.argv[1]))
    if len(sys.argv) > 2:
        make_cidoc(Path(sys.argv[2]))
