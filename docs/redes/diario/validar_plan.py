# Valida un plan diario: python3 docs/redes/diario/validar_plan.py docs/redes/diario/AAAA-MM-DD/plan.json
# Chequea campos, ids, horarios (2 reels: 13:30 y 20:30), escenas, duración, cierres, sitio, aclaraciones y palabras prohibidas.
import json,re,sys
p=sys.argv[1]; d=json.load(open(p))
fecha=d['fecha']; mmdd=fecha[5:7]+fecha[8:10]
err=[]
PLANOS={'personaje','objeto','chat','documento','calle','contraste','impacto','cierre'}
EMO={'preocupado','enojado','aliviado','sorprendido','neutro'}
OBJ={'telegrama','contrato','recibo','celular','llave','auto','calendario','reloj','credencial','ticket','casco','grafico','velocimetro','sobre','lupa','lista'}
GANCHOS={'pregunta que duele','error caro','dato que sorprende','escena en curso','contradicción'}
SITIO={'vita':'estudiojuridicovita.com','mkt':'kocosmkt.com','cob':'comparatuobrasocial.com','autos':'autoskocos.com'}
PROH=['agencia kocos','orvian','botón','boton','comentá o mandanos']
ids=set()
def chk_id(i):
    if i in ids: err.append(f'id repetido {i}')
    ids.add(i)
def chk_texto(m,pz,reel):
    t=pz['texto_publicacion']; pal=pz['palabra']
    if f'Escribinos {pal} al WhatsApp desde {SITIO[m]}' not in t: err.append(f'{pz["id"]}: falta línea de cierre con sitio')
    if 'Situación ilustrativa.' not in t: err.append(f'{pz["id"]}: falta aclaración')
    if m=='vita' and 'no reemplaza una consulta' not in t: err.append(f'{pz["id"]}: falta aclaración VITA')
    if reel and 'Voz generada con IA.' not in t: err.append(f'{pz["id"]}: falta voz IA')
    if not 3<=len(pz['hashtags'])<=5: err.append(f'{pz["id"]}: hashtags {len(pz["hashtags"])}')
rep={}
for m in ('vita','mkt','cob','autos'):
    b=d['marcas'][m]; reels=b['reels']
    if len(reels)!=2: err.append(f'{m}: {len(reels)} reels')
    tipos=[]
    for k,(r,h) in enumerate(zip(reels,['13:30','20:30']),1):
        chk_id(r['id'])
        if r['id']!=f'{m}-{mmdd}-r{k}': err.append(f'id {r["id"]}')
        if r['hora']!=h: err.append(f'{r["id"]} hora {r["hora"]}')
        for c in ('serie','palabra','voz','velocidad','personaje','lugar','escenas','texto_publicacion','hashtags','tipo_gancho'):
            if not r.get(c): err.append(f'{r["id"]} falta {c}')
        if r['tipo_gancho'] not in GANCHOS: err.append(f'{r["id"]} tipo_gancho')
        tipos.append(r['tipo_gancho'])
        v=int(r['velocidad'].strip('+%'))
        if not 12<=v<=20: err.append(f'{r["id"]} velocidad')
        es=r['escenas']
        if not 7<=len(es)<=12: err.append(f'{r["id"]} escenas {len(es)}')
        pal=0
        for e in es:
            if e['plano'] not in PLANOS: err.append(f'{r["id"]} plano {e["plano"]}')
            if e['emocion'] not in EMO: err.append(f'{r["id"]} emocion {e["emocion"]}')
            if e['objeto'] not in OBJ: err.append(f'{r["id"]} objeto {e["objeto"]}')
            pal+=len(re.findall(r"[\wáéíóúñü%\.]+",e['dice']))
            for w in e['enfasis']:
                if w.lower() not in e['dice'].lower(): err.append(f'{r["id"]} énfasis «{w}» no está en «{e["dice"]}»')
        seg=pal/2.6; rep[r['id']]=(len(es),pal,round(seg,1))
        if not 20<=seg<=35: err.append(f'{r["id"]} duración {seg:.1f}s')
        g=es[0]['dice']; palabras=g.split()
        if len(palabras)>10: err.append(f'{r["id"]} gancho largo ({len(palabras)} palabras)')
        if not es[-1]['dice'].startswith(f'Escribinos {r["palabra"]} al WhatsApp'): err.append(f'{r["id"]} cierre')
        if es[-1]['plano']!='cierre': err.append(f'{r["id"]} plano de cierre')
        chk_texto(m,r,True)
    if len(set(tipos))!=len(tipos): err.append(f'{m}: tipos de gancho repetidos')
    c=b['carrusel']; chk_id(c['id'])
    if c['id']!=f'{m}-{mmdd}-c' or c['hora']!='11:00': err.append(f'{m} carrusel id/hora')
    if not 6<=len(c['laminas'])<=8: err.append(f'{m} láminas {len(c["laminas"])}')
    if c['laminas'][-1]['cuerpo']!=f'Escribinos {c["palabra"]} al WhatsApp.': err.append(f'{m} carrusel cierre')
    chk_texto(m,c,False)
    po=b['post']; chk_id(po['id'])
    if po['id']!=f'{m}-{mmdd}-p' or po['hora']!='18:00': err.append(f'{m} post id/hora')
    if f'Escribinos {po["palabra"]} al WhatsApp' not in po['cuerpo']: err.append(f'{m} post cierre')
    chk_texto(m,po,False)
    hs=b['historias']
    for k,(h,hh) in enumerate(zip(hs,['09:30','19:30']),1):
        chk_id(h['id'])
        if h['id']!=f'{m}-{mmdd}-h{k}' or h['hora']!=hh: err.append(f'{h["id"]} id/hora')
        if h['tipo'] not in ('pregunta','mito','te-paso','dato'): err.append(f'{h["id"]} tipo')
        if not h['cuerpo'].endswith(f'Respondé esta historia o escribinos {h["palabra"]} al WhatsApp.'): err.append(f'{h["id"]} cierre')
    if len(hs)!=2: err.append(f'{m} historias')
txt=json.dumps(d,ensure_ascii=False).lower()
for w in PROH:
    if w in txt: err.append(f'palabra prohibida: {w}')
for k,v in rep.items(): print(k,'escenas',v[0],'palabras',v[1],'seg',v[2])
print('ERRORES:' if err else 'OK', *err, sep='\n')
