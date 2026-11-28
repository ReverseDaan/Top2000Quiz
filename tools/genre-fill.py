# Vult ontbrekende genres aan nadat tools/enrich.mjs (Deezer) is gelopen. Draai: python3 tools/genre-fill.py
# 1) zelfde artiest: meest voorkomende genre van zijn andere nummers (Deezer-gegevens);
# 2) rest: eigen inschatting per artiest (hieronder), met dezelfde genrenamen als Deezer.
import json, os, re, collections
EIGEN = {
 'Pop': ['Jason Paige','Abel','Alderliefste & Ramses Shaffy & Liesbeth List','André van Duin','Armand','Band Aid','Barry Ryan','Bloem','Cher','Claude','Cutting Crew','De Sjonnies','Dusty Springfield','Falco','Flemming','Floor Jansen','Goldband','Gé Reinders','HUNTR/X','Helene Fischer','Hero','Hiigo','Is Ook Schitterend','Japan','Julio Iglesias','Karin Bloemen','Klein Orkest','Lee Towers','Lex Uiting','Lisa Lois','Novastar','Oôs Joôs','P!nk','P!nk ft. Nate Ruess','René Klijn','Sef','Sia','Son Mieux','Sophie Straat','Stef Ekkel & René Karst','Suzan & Freek & Claude','The Cats','Tröckener Kecks','Valensia','Venice'],
 'Rock': ['Anouk','BAP','Blue Öyster Cult','Brainbox','Bökkers','Chi Coltrane','Claw Boys Claw','Cockney Rebel','Cuby & The Blizzards','Cuby & the Blizzards','DI-RECT','De Dijk','Diesel','Emerson, Lake & Palmer','Fish','Golden Earrings','Gorki','Gruppo Sportivo','Herman Brood','Herman Brood & Henny Vrienten','Herman Brood & His Wild Romance','Jackson Browne','John Miles','Kane','Kayak','Liquido','Lucifer','Marillion','Mark & Clark Band','Mark Knopfler','Mark Knopfler & James Taylor','Neet Oét Lottum','Patti Smith Group','Robert Cray Band','Roger Glover & Guests','Spider Murphy Gang','Stevie Ray Vaughan','Sweet','The Babys','The Band','The Buoys','Zucchero'],
 'Alternative': ['Bastille','Blaudzun','Bush','Elbow','Johan','London Grammar','Lorde','MGMT','Manu Chao','The The','Therapy?'],
 'Singer & Songwriter': ['Boudewijn de Groot','Boudewijn de Groot & Elly Nieman','Claudia de Breij','Daniël Lohues','Dotan','Drs. P','Ede Staal','Frans Halsema','Gerard Cox','Herman van Veen','Jenny Arean & Frans Halsema','Liesbeth List & Ramses Shaffy','Maaike Ouboter','Maarten van Roozendaal','Ramses Shaffy','Reinhard Mey','Robert Long','Wim Sonneveld',"Youp van 't Hek"],
 'Rap/Hip Hop': ['Fugees','Joost','Kanye West & Jay-Z','Kyteman','Skik','Snelle','Typhoon'],
 'Dance': ['Darude','Loreen','Wildstylez ft. Niels Geusebroek','Chic'],
 'Folk': ['Duncan Browne','Melanie','Rowwen Hèze'],
 'R&B': ['Ben E. King','Silk Sonic (Bruno Mars & Anderson .Paak)','The Amazing Stroopwafels'],
 'Electro': ['Kraftwerk'], 'Jazz': ['Buena Vista Social Club'], 'Country': ['Ilse DeLange'],
}
# Deze genres bestaan niet meer; nummers zijn per positie ondergebracht (rest valt terug op Pop).
VERVALLEN = {'Kids', 'Christian', 'Classical', 'Disco'}
HERINDELEN = {481: 'Dance', 1978: 'Dance', 1983: 'Dance'}
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'top2000.json')
data = json.load(open(path, encoding='utf-8')); songs = data['songs']
by = collections.defaultdict(collections.Counter)
for s in songs:
    if s.get('gn'): by[s['a']][s['gn']] += 1
first = lambda a: re.split(r'\s*(?:&|,|/|\+|\bfeat\.?|\bft\.?|\bfeaturing\b|\bvs\.?| x )\s*', a, flags=re.I)[0]
eigen = {a: g for g, arts in EIGEN.items() for a in arts}
n1 = n2 = 0
for s in songs:
    s.pop('gnsrc', None)
    if s['p'] in HERINDELEN: s['gn'] = HERINDELEN[s['p']]
    elif s.get('gn') in VERVALLEN: s['gn'] = 'Pop'
    if s.get('gn'): continue
    c = by.get(s['a']) or by.get(first(s['a']))
    if c: s['gn'] = c.most_common(1)[0][0]; n1 += 1
    elif s['a'] in eigen: s['gn'] = eigen[s['a']]; n2 += 1
json.dump(data, open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
left = [s for s in songs if not s.get('gn')]
print(f'via artiest: {n1}, eigen inschatting: {n2}, nog zonder genre: {len(left)}', sorted({s['a'] for s in left}))
print(collections.Counter(s['gn'] for s in songs if s.get('gn')).most_common(20))
