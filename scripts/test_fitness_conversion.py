import importlib.util
from pathlib import Path
import unittest
spec=importlib.util.spec_from_file_location('converter',Path(__file__).parent/'convert-fitness-plan.py'); converter=importlib.util.module_from_spec(spec);spec.loader.exec_module(converter)
class ConversionTests(unittest.TestCase):
    def test_source_and_pending_state_are_preserved_and_unknown_weights_stay_null(self):
        source={'plan':{'nombre':'Synthetic plan','duracion_semanas':12,'minutos_maximos_por_sesion':60},'configuracion_entrenamiento':{'descanso_entre_series_segundos':90,'vuelta_a_la_calma_minutos':5},'rutinas':[{'id':'A','duracion_estimada_minutos':40,'requiere_autorizacion_especifica':True,'ejercicios':[{'id':'row','nombre':'Remo sentado con banda','series':2,'repeticiones':12,'resistencia':'Ligera'},{'id':'curl','nombre':'Curl de biceps sentado','series':2,'repeticiones_por_lado':10,'peso_por_mano_lb':2}]}], 'distribucion_semanal':[{'dia':'lunes','rutina_id':'A','enfoque':'Pending routine'},{'dia':'domingo','rutina_id':None,'enfoque':'Descanso'}], 'consideraciones_medicas':{'condiciones_para_iniciar':{'entrenamiento_de_fuerza':'Pendiente de valoración'}},'rutina_temporal_sin_autorizacion_de_fuerza':{'activa_hasta_valoracion_medica':True,'dias':['lunes'],'actividad':'Caminata y movilidad sin dolor','duracion_minutos':{'minimo':15,'maximo':30}}}
        d=converter.convert(source,'synthetic')
        self.assertEqual(source,d['plan']['source_document']); self.assertTrue(d['plan']['strength_clearance_pending']); self.assertEqual(2,d['schema_version'])
        self.assertIsNone(d['plan']['days'][0]['exercises'][0]['suggested_weight']);self.assertEqual('lb',d['plan']['days'][0]['exercises'][1]['suggested_weight']['unit']);self.assertTrue(d['plan']['days'][0]['exercises'][1]['per_side'])
        self.assertEqual({'min':900,'max':1800},d['plan']['temporary_days'][0]['exercises'][0]['duration_seconds']);self.assertEqual([],d['plan']['temporary_days'][1]['exercises']);self.assertEqual(7,d['plan']['days'][1]['weekday']);self.assertEqual(7,d['plan']['temporary_days'][1]['weekday'])
if __name__=='__main__': unittest.main()
