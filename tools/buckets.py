"""Verdeelt de Top 2000 in 5 bakken (elk nummer in precies één) op basis van metadata: taal, jaar en genre.
Taal (NL / EN / overig) is een eigen inschatting. Gebruik: python3 tools/buckets.py <uit.xlsx>"""
import json, re, sys, statistics, collections

SONGS = json.load(open('data/top2000.json', encoding='utf-8'))['songs']

# Artiesten die (vrijwel) altijd Nederlandstalig zijn; per nummer verfijnd met NL_EXTRA / NOT_NL
NL_ARTISTS = """Klein Orkest|Wim Sonneveld|Stef Bos|Acda en De Munnik|Guus Meeuwis|Guus Meeuwis & Vagant|Marco Borsato|Marco Borsato, Armin van Buuren & Davina Michelle|Miss Montreal|Ramses Shaffy|Liesbeth List & Ramses Shaffy|Alderliefste & Ramses Shaffy & Liesbeth List|André Hazes|André Hazes Jr.|André Hazes & Paul De Leeuw|André Hazes & Gerard Joling|Claudia de Breij|René Karst|Stef Ekkel & René Karst|Rob de Nijs|Yves Berendse|Frans Halsema|De Dijk|Frank Boeijen Groep|BLØF|BLØF ft. Geike|S10 & BLØF|Rowwen Hèze|Normaal|Doe Maar|Van Dik Hout|Suzan & Freek|Suzan & Freek & Snelle|Suzan & Freek & Claude|Bankzitters|Het Goede Doel|Paul de Leeuw|Paul de Leeuw & Simone Kleinsma|Alderliefste & Paul De Leeuw|Ede Staal|Diggy Dex|Diggy Dex ft. JW Roy|Diggy Dex & Vali|Daniël Lohues|De Poema's|Bökkers|Herman van Veen|Jenny Arean & Frans Halsema|Karin Bloemen|Youp van 't Hek|Drs. P|Maarten van Roozendaal|Robert Long|Gerard Cox|Henk Wijngaard|Henk Westbroek|Jan Smit|Marco Schuitmaker|Lex Uiting|Toontje Lager|Gé Reinders|Hans de Booij|René Klijn|Nick & Simon|Snelle|Snelle & Maan|Roxy Dekker|De Jeugd Van Tegenwoordig|Typhoon|Thomas Acda, Paul de Munnik, Maan & Typhoon|Maan|Maan x Goldband|Goldband|Meau|Meau ft. Racoon|Pommelien Thijs|Pommelien Thijs & Jaap Reesema|Pommelien Thijs & Meau|Froukje|Bloem|Maaike Ouboter|Spinvis|Veldhuis & Kemper|Clouseau|Armand|Sef|De Sjonnies|De Kast|Drukwerk|Tröckener Kecks|Metejoor & Hannah Mae|Is Ook Schitterend|Twarres|Neet Oét Lottum|Oôs Joôs|Joost|Skik|Abel|Valensia|Gorki|K3|Hiigo|Flemming|Sophie Straat|The Opposites|Henk Westbroek|Boudewijn de Groot|Boudewijn de Groot & Elly Nieman|Herman Brood & Henny Vrienten|Lee Towers|André van Duin|Charly Lownoise & Mental Theo|Bente|Rondé|Hero|Lisa Lois|Ten Sharp""".split('|')
NOT_NL = {  # titels die door woordherkenning of artiestenlijst ten onrechte als NL zouden tellen
    'Snow (Hey Oh)', 'Ben', 'Oh Well (Albumversie)', 'Hijo De La Luna', 'Non, Je Ne Regrette Rien', 'Atemlos Durch Die Nacht (Albumversie)',
    'Gute Nacht Freunde', 'Ich Bin Wie Du', "You'll Never Walk Alone", 'She', 'Gaia', 'Hallelujah'}
OTHER_LANG_ARTISTS = {  # niet-Nederlands, niet-Engels (Duits, Frans, Spaans, Italiaans)
    'Helene Fischer', 'Peter Maffay', 'Nena', 'Falco', 'Rammstein', 'Reinhard Mey', 'Marianne Rosenberg', 'Herbert Grönemeyer', 'Matthias Reim',
    'BAP', 'Spider Murphy Gang', 'Édith Piaf', 'Jacques Brel', 'Charles Aznavour', 'Michel Fugain', 'Michel Sardou', 'Patrick Bruel', 'Gilbert Bécaud', 'Stromae',
    'Barbara Pravi', 'Mecano', 'Eros Ramazzotti', 'Eros Ramazzotti & Tina Turner', 'Zucchero', 'Laura Pausini', 'Paolo Conte', 'Julio Iglesias', 'Gigi D\'agostino',
    'Manu Chao', 'Buena Vista Social Club', 'Les Poppys', 'Andrea Bocelli', 'Andrea Bocelli & Giorgia', 'Patrick Hernandez', }
DUTCH_WORDS = re.compile(r"\b(de|het|een|ik|je|jij|jou|mijn|niet|van|voor|met|dat|dit|zijn|ben|wil|kan|nog|maar|ook|nooit|altijd|geen|aan|bij|naar|hoe|wat|wie|als|dan|toch|alles|liefde|leven|zon|nacht|regen|vandaag|morgen|hier|daar)\b", re.I)
EN_WORDS = re.compile(r"\b(the|you|and|my|me|love|to|of|in|on|it|is|i|your|we|no|all|a)\b", re.I)

def language(s):
    if s['t'] in ('She',) or s['t'] in ('Gaia',) or (s['a'] == 'Lisa Lois'): return 'Engels'
    if s['t'] == 'Mijn Vlakke Land': return 'Nederlands'
    if s['a'] in OTHER_LANG_ARTISTS or s['t'] in ('Hijo De La Luna', 'Non, Je Ne Regrette Rien', 'Gute Nacht Freunde', 'Atemlos Durch Die Nacht (Albumversie)', 'Ich Bin Wie Du'): return 'Overig'
    if s['t'] in NOT_NL: return 'Engels'
    if s['a'] in NL_ARTISTS:
        if s['a'] == 'Lee Towers' and 'Walk' in s['t']: return 'Engels'
        if s['a'] in ('Hero', 'Ten Sharp') and not DUTCH_WORDS.search(s['t']): return 'Engels'
        return 'Nederlands'
    if DUTCH_WORDS.search(s['t']) and not EN_WORDS.search(s['t']): return 'Nederlands'
    return 'Engels'

BAKKEN = {
    1: ('Nederlandstalig', 'Alle Nederlandstalige nummers (alle jaren)'),
    2: ('Rock & metal tot 1990', 'Niet-Nederlands, jaar < 1990, genre Rock / Metal / Alternative'),
    3: ('Pop, soul & overig tot 1990', 'Niet-Nederlands, jaar < 1990, alle overige genres'),
    4: ('Jaren 90 & 00', 'Niet-Nederlands, 1990 t/m 2009'),
    5: ('2010 en later', 'Niet-Nederlands, 2010 of later'),
}
def bucket(s):
    if s['lang'] == 'Nederlands': return 1
    if s['y'] < 1990: return 2 if s['gn'] in ('Rock', 'Metal', 'Alternative') else 3
    return 4 if s['y'] < 2010 else 5

for s in SONGS:
    s['lang'] = language(s); s['bak'] = bucket(s)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'bakken.xlsx'
    assert len(SONGS) == 2000 and all(s['bak'] in BAKKEN for s in SONGS) and len({s['p'] for s in SONGS}) == 2000
    by = collections.defaultdict(list)
    for s in SONGS: by[s['bak']].append(s)
    print({k: len(v) for k, v in sorted(by.items())}, sum(len(v) for v in by.values()))
    print('taal:', collections.Counter(s['lang'] for s in SONGS))
    json.dump({str(s['p']): s['bak'] for s in SONGS}, open('/tmp/bakken.json', 'w'))
    # ---------- Excel ----------
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.utils import get_column_letter
    wb = Workbook()
    head_font = Font(bold=True, color='FFFFFF'); head_fill = PatternFill('solid', fgColor='3B3B3B')
    def style(ws, widths, wrap_cols=()):
        for c in ws[1]: c.font = head_font; c.fill = head_fill; c.alignment = Alignment(vertical='center', wrap_text=True)
        ws.freeze_panes = 'A2'
        for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w
        ws.auto_filter.ref = ws.dimensions
    ws = wb.active; ws.title = 'Nummers'
    ws.append(['Positie', 'Artiest', 'Titel', 'Jaar', 'Genre', 'Taal (inschatting)', 'Bak', 'Bak naam'])
    for s in sorted(SONGS, key=lambda s: s['p']): ws.append([s['p'], s['a'], s['t'], s['y'], s['gn'], s['lang'], s['bak'], BAKKEN[s['bak']][0]])
    style(ws, [9, 30, 42, 7, 18, 16, 6, 28])

    ws = wb.create_sheet('Bakken')
    decs = list(range(1950, 2030, 10))
    ws.append(['Bak', 'Naam', 'Definitie', 'Aantal nummers', '% van 2000', 'Gemiddeld jaar', 'Jaar min', 'Jaar max', 'Spreiding jaar (SD)', 'Dominant decennium', 'Aandeel dominant decennium',
               'Genre 1', 'Genre 2', 'Genre 3', 'Aandeel genre 1', '% Nederlandstalig', '% Rock/metal/alternative'] + [str(d) + 's' for d in decs])
    for k, (nm, df) in BAKKEN.items():
        v = by[k]; ys = [s['y'] for s in v]; n = len(v)
        dc = collections.Counter(s['y'] // 10 * 10 for s in v); gc = collections.Counter(s['gn'] for s in v).most_common(3)
        dd, dn = dc.most_common(1)[0]
        g = [x[0] for x in gc] + [''] * (3 - len(gc))
        ws.append([k, nm, df, n, round(n / 20, 1), round(statistics.mean(ys), 1), min(ys), max(ys), round(statistics.pstdev(ys), 1), str(dd) + 's', round(dn / n, 2),
                   g[0], g[1], g[2], round(gc[0][1] / n, 2), round(sum(1 for s in v if s['lang'] == 'Nederlands') / n, 2),
                   round(sum(1 for s in v if s['gn'] in ('Rock', 'Metal', 'Alternative')) / n, 2)] + [dc.get(d, 0) for d in decs])
    ws.append([]); ws.append(['', 'Totaal', '', sum(len(v) for v in by.values())])
    style(ws, [5, 28, 52, 12, 10, 12, 9, 9, 12, 14, 14, 20, 20, 20, 12, 14, 16] + [7] * len(decs))

    ws = wb.create_sheet('Coherentie (metadata)')
    allsd = statistics.pstdev([s['y'] for s in SONGS])
    ws.append(['Bak', 'Naam', 'SD jaar binnen bak', 'SD jaar alle nummers', 'Verhouding (<1 = samenhangender dan het geheel)', 'Aandeel grootste genre binnen bak', 'Aandeel grootste genre in alle nummers'])
    topall = collections.Counter(s['gn'] for s in SONGS).most_common(1)[0][1] / 2000
    for k, (nm, df) in BAKKEN.items():
        v = by[k]; sd = statistics.pstdev([s['y'] for s in v]); gc = collections.Counter(s['gn'] for s in v).most_common(1)[0][1] / len(v)
        ws.append([k, nm, round(sd, 1), round(allsd, 1), round(sd / allsd, 2), round(gc, 2), round(topall, 2)])
    ws.append([]); ws.append(['', 'Let op: dit meet alleen samenhang in jaar en genre. De echte interne en externe coherentie (welke nummers dezelfde mensen kennen) is pas te bepalen met de antwoorden van de deelnemers.'])
    style(ws, [5, 28, 16, 16, 24, 22, 22])

    ws = wb.create_sheet('Status en vervolg')
    rows = [
        ['Onderdeel', 'Status', 'Toelichting'],
        ['2000 nummers in precies één van 5 bakken', 'Klaar (eerste versie)', 'Op basis van taal, releasejaar en genre. Gecontroleerd: 2000 unieke posities, elk in één bak.'],
        ['Taal (Nederlands / Engels / overig)', 'Eigen inschatting', 'Niet in de lijst zelf aanwezig. Afgeleid van een artiestenlijst en Nederlandse woorden in titels. Enkele grensgevallen kunnen anders liggen.'],
        ['Genre', 'Eigen inschatting', 'Zoals eerder opgebouwd (online genre waar beschikbaar, anders afgeleid per artiest).'],
        ['Omvang en kenmerken per bak', 'Klaar', 'Zie tabblad Bakken.'],
        ['Interne en externe coherentie op kennis', 'Wacht op data', 'Heeft de antwoorden per deelnemer nodig (export uit de app: Deelnemers > Exporteer naar Excel).'],
        ['Prestaties per bak per deelnemer + steekproefgrootte', 'Wacht op data', 'Idem. Nummers die iemand niet heeft getest tellen als "niet getest", niet als fout.'],
        ['Optimale selectie van vijf teamleden', 'Wacht op data', 'Kan pas als er genoeg overlap is tussen de deelnemers.'],
        ['Vergelijking met data-gedreven clustering', 'Wacht op data', 'Chronologisch, genre, hybride (dit bestand) en data-gedreven worden dan naast elkaar gelegd.'],
    ]
    for r in rows: ws.append(r)
    style(ws, [48, 24, 110])
    wb.save(out); print('opgeslagen:', out)
