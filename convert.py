import json

with open('countries.json', 'r', encoding='utf-8') as f:
    data = json.load(f)

converted = []
for c in data:
    # Mapear para o formato da v3.1 esperado pelo script.js
    cca3 = c.get('cca3', '')
    country = {
        'name': c.get('name', {}),
        'cca3': cca3,
        'flags': {
            'png': f'https://flagcdn.com/w320/{c.get("cca2", "").lower()}.png',
            'svg': f'https://flagcdn.com/64x48/{c.get("cca2", "").lower()}.png', # fallback simples
            'alt': f'Bandeira de {c.get("name", {}).get("common", "")}'
        },
        'population': c.get('area', 0), # O dataset mledoze às vezes tem área mas não população em todos, vamos tentar pegar o que tem
        'region': c.get('region', ''),
        'subregion': c.get('subregion', ''),
        'capital': c.get('capital', []),
        'languages': c.get('languages', {}),
        'currencies': c.get('currencies', {}),
        'translations': c.get('translations', {})
    }
    
    # Adicionar população se disponível (o mledoze v2 tem population, vamos checar)
    if 'population' in c:
        country['population'] = c['population']
    
    converted.append(country)

with open('countries_v3.json', 'w', encoding='utf-8') as f:
    json.dump(converted, f, ensure_ascii=False, indent=2)
