#!/usr/bin/env python3
"""Convert the supplied Spanish training/nutrition format to Fitness schema 2.
Does not assign an account, import a plan, invent measurements, or grant clearance.
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import unicodedata

def normalized(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text.lower()) if not unicodedata.combining(c))

def interval(value, factor=1):
    if isinstance(value, dict):
        return {'min': value['minimo'] * factor, 'max': value['maximo'] * factor}
    return {'min': value * factor, 'max': value * factor}

def section(title, value):
    def lines(x, indent=0):
        if isinstance(x, dict):
            return '\n'.join('  '*indent + str(k).replace('_',' ') + ': ' + (('\n' + lines(v, indent+1)) if isinstance(v,(dict,list)) else lines(v)) for k,v in x.items())
        if isinstance(x, list):
            return '\n'.join('  '*indent + '• ' + lines(v, indent+1) for v in x)
        return 'Sin especificar' if x is None else ('Sí' if x is True else 'No' if x is False else str(x))
    return {'title':title,'text':lines(value)}

def convert(source, external_id, version='1'):
    for key in ['plan','rutinas','distribucion_semanal','configuracion_entrenamiento']:
        if key not in source: raise ValueError('Missing source field: ' + key)
    definitions = {}
    for r in source['rutinas']:
        for e in r['ejercicios']:
            key = normalized(e['nombre'])
            if key not in definitions: definitions[key] = copy.deepcopy(e)
    image_keys = {'sentadilla hacia una silla':'chair-squat','abduccion de cadera de pie':'hip-abduction','extension de rodilla sentada':'knee-extension','extension suave de rodillas':'knee-extension','elevacion de talones':'calf-raise','press de pecho con mancuernas':'bench-press','remo sentado con banda':'band-row','curl de biceps sentado':'seated-curl','elevaciones laterales sentada':'lateral-raise','caminata continua':'walking','caminata suave':'walking','caminadora':'walking','movilidad de hombros':'shoulder-mobility','movilidad de tobillos sentada':'ankle-mobility','respiracion relajada':'breathing','extension de cadera de pie':'hip-extension','flexion de rodilla de pie':'leg-curl'}
    config = source['configuracion_entrenamiento']
    def exercise(original, category=None):
        e = dict(definitions.get(normalized(original['nombre']), {}), **original)
        name = normalized(e['nombre'])
        kind = category or ('cardio' if 'camin' in name else 'recovery' if 'respiracion' in name else 'mobility' if 'movilidad' in name or name == 'extension suave de rodillas' else 'strength')
        notes = []
        if e.get('nombre_ingles'): notes.append(e['nombre_ingles'])
        if e.get('equipo'): notes.append('Equipo: ' + e['equipo'])
        if e.get('musculos'): notes.append('Músculos: ' + ', '.join(e['musculos']))
        if e.get('instrucciones'): notes.extend(e['instrucciones'])
        if e.get('alternativa'): notes.append('Alternativa del archivo: ' + e['alternativa'])
        if e.get('resistencia'): notes.append('Resistencia: ' + e['resistencia'])
        if e.get('velocidad_inicial_kmh'): notes.append('Velocidad orientativa del archivo: ' + str(e['velocidad_inicial_kmh']['minimo']) + '–' + str(e['velocidad_inicial_kmh']['maximo']) + ' km/h.')
        if 'inclinacion_porcentaje' in e: notes.append('Inclinación: ' + str(e['inclinacion_porcentaje']) + '%.')
        weight = e.get('peso_por_mano_lb', e.get('peso_lb'))
        if 'peso_por_mano_lb' in e: notes.append('La carga indicada es por mano.')
        return {'id':e['id'],'name':e['nombre'],'sets':e.get('series',1),'repetitions':interval(e.get('repeticiones_por_lado', e.get('repeticiones'))) if 'repeticiones_por_lado' in e or 'repeticiones' in e else None,
            'duration_seconds':interval(e['duracion_minutos'],60) if 'duracion_minutos' in e else None,'suggested_weight':{'value':weight,'unit':'lb'} if weight is not None else None,'per_side':'repeticiones_por_lado' in e,'notes':'\n'.join(notes) or None,'category':kind,'image_key':image_keys.get(name),'rest_seconds':e.get('descanso_segundos')}
    days=[]
    routines = {r['id']:r for r in source['rutinas']}
    for scheduled in source['distribucion_semanal']:
        i=['lunes','martes','miercoles','jueves','viernes','sabado','domingo'].index(normalized(scheduled['dia']))+1
        rid=scheduled['rutina_id']; routine=routines.get(rid)
        day={'weekday':i,'title':scheduled['enfoque'],'notes':None,'exercises':[]}
        if routine:
            day['notes']='Rutina '+rid+'. Estimación del archivo: '+str(routine['duracion_estimada_minutos'])+' min. Máximo orientativo por sesión: '+str(source['plan']['minutos_maximos_por_sesion'])+' min. Incluye descansos y no es obligatorio completar el máximo.'
            if routine.get('requiere_autorizacion_especifica'): day['notes']+=' Pendiente de valoración específica antes de fuerza.'
            if routine.get('calentamiento'):
                warm=routine['calentamiento']; day['exercises'].append(exercise({'id':rid+'-warmup','nombre':'Caminata suave','duracion_minutos':warm['duracion_minutos'],'instrucciones':[warm['ejercicio']]},'cardio'))
            day['exercises'] += [exercise(e) for e in routine['ejercicios']]
            if routine.get('cardio'): day['exercises'].append(exercise(dict(routine['cardio'],id=rid+'-cardio',nombre='Caminadora'),'cardio'))
            day['exercises'].append(exercise({'id':rid+'-cooldown','nombre':'Vuelta a la calma','duracion_minutos':config['vuelta_a_la_calma_minutos'],'instrucciones':['Actividad suave, dentro de lo autorizado y sin síntomas.']},'recovery'))
        days.append(day)
    medical=source.get('consideraciones_medicas',{})
    pending=medical.get('condiciones_para_iniciar',{}).get('entrenamiento_de_fuerza','').startswith('Pendiente')
    temporary=None
    if pending:
        temp=source.get('rutina_temporal_sin_autorizacion_de_fuerza')
        if not temp or not temp.get('activa_hasta_valoracion_medica'): raise ValueError('Pending clearance needs an explicit temporary routine.')
        temporary=[]
        for d in source['distribucion_semanal']:
            i=['lunes','martes','miercoles','jueves','viernes','sabado','domingo'].index(normalized(d['dia']))+1
            active=normalized(d['dia']) in [normalized(day) for day in temp['dias']]
            temporary.append({'weekday':i,'title':'Rutina temporal · caminata suave y movilidad' if active else 'Descanso','notes':'Solo dentro de la autorización médica general y sin síntomas. Fuerza y abdominales directos no habilitados. Se permiten pausas.' if active else None,
                'exercises':[exercise({'id':'temporary-walk','nombre':'Caminata suave','duracion_minutos':temp['duracion_minutos'],'instrucciones':['Actividad: '+temp['actividad'],'Este intervalo es la duración total de la rutina temporal; no suma automáticamente otras sesiones.']},'cardio')] if active else []})
    nutrition=source.get('nutricion'); guide=None
    if nutrition:
        macros=nutrition['macronutrientes_diarios']
        guide={'goal':nutrition['objetivo'],'calories':interval(nutrition['calorias_diarias_iniciales_orientativas']),'protein_grams':interval(macros['proteinas_g']),'fat_grams':interval(macros['grasas_g']),'fiber_grams':interval(nutrition['fibra_diaria_g']),'water_liters':interval(nutrition['agua_diaria_litros_orientativos']),
            'menus':[section(name.replace('_',' ').capitalize()+' · ejemplo',foods) for name,foods in nutrition['ejemplo_menu_diario'].items()],
            'guidance':[section('Referencias nutricionales del archivo', {k:v for k,v in nutrition.items() if k not in ['ejemplo_menu_diario','alimentos_recomendados','reglas']}),section('Alimentos del plan',nutrition['alimentos_recomendados']),section('Reglas del plan',nutrition['reglas'])]}
    plan={'external_id':external_id,'name':source['plan']['nombre'],'version':str(version),'language':'es','timezone':'America/Costa_Rica','start_date':None,
        'description':'Plan convertido para importación manual. Mantiene las indicaciones del archivo; no constituye una nueva valoración clínica. Las metas de 12 semanas y el objetivo de peso final son distintos. No se avanza de fase ni se habilita fuerza automáticamente.',
        'general_rest_seconds':config['descanso_entre_series_segundos'],'days':days,'duration_weeks':source['plan']['duracion_semanas'],'strength_clearance_pending':pending,'temporary_days':temporary,
        'guidance':[section('Perfil y objetivos',{'perfil':source.get('perfil'),'objetivos':source.get('objetivos')}),section('Condiciones, restricciones y señales de alarma',medical),section('Equipamiento disponible',source.get('equipamiento')),section('Cómo entrenar',config),section('Reglas de progresión',source.get('reglas_de_progresion')),section('Seguimiento',source.get('seguimiento')),section('Observaciones de conversión', ['El rango temporal de 15–30 min durante 5 días equivale a 75–150 min semanales; el objetivo de fase 1 del archivo es 75–90 min. No se aumenta automáticamente al extremo superior.','Las calorías, agua y macronutrientes son referencias del archivo; las cantidades de comida del menú no permiten calcular su aporte exacto.','Las fases, duración estimada y la meta final se conservan como referencias. Su cumplimiento no se deduce del calendario.'])],
        'phases':[{'name':p['nombre'],'start_week':p['semana_inicio'],'end_week':p['semana_fin'],'notes':section('',{k:v for k,v in p.items() if k not in ['nombre','semana_inicio','semana_fin']})['text']} for p in source.get('progresion',[])],
        'nutrition':guide,'source_document':copy.deepcopy(source)}
    document={'schema_version':2,'import_mode':'upsert','plan':plan}
    if len(json.dumps(document,ensure_ascii=False).encode()) > 96*1024: raise ValueError('Converted plan exceeds 96 KiB; do not truncate it.')
    return document

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('source');parser.add_argument('destination');parser.add_argument('--external-id',required=True);parser.add_argument('--version',default='1');args=parser.parse_args()
    source=json.loads(Path(args.source).read_text(encoding='utf-8-sig'))
    document=convert(source,args.external_id,args.version)
    raw=json.dumps(document,ensure_ascii=False,indent=2)
    if len(raw.encode()) > 96*1024: raw=json.dumps(document,ensure_ascii=False,separators=(',',':'))
    Path(args.destination).write_text(raw+'\n',encoding='utf-8')
    print('Converted schema 2 plan; medical status preserved; no account or database modified.')
if __name__=='__main__': main()
