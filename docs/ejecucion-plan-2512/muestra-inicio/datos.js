// Datos inventados para la muestra. Ninguna cifra es real.
window.DATOS={negocios:[
 {id:'juridico',nombre:'VITA Abogados',corto:'VITA',rubro:'Jurídico',tinta:'#e2bd78',fondo:'#1b2c4d',captados:4,esperan:10,seguimiento:23,semana:{escribieron:53,captados:6},dias:[5,8,6,9,7,11,7]},
 {id:'marketing',nombre:'Kocos Marketing',corto:'Marketing',rubro:'Marketing',tinta:'#ff8a4c',fondo:'#23211f',captados:2,esperan:4,seguimiento:11,semana:{escribieron:21,captados:2},dias:[2,3,1,4,3,5,3]},
 {id:'coberturas_medicas',nombre:'Compara Tu Obra Social',corto:'Compara',rubro:'Coberturas',tinta:'#83dcae',fondo:'#123a30',captados:3,esperan:2,seguimiento:14,semana:{escribieron:34,captados:5},dias:[4,5,3,6,5,6,5]},
 {id:'agencia_0km',nombre:'Automotores Kocos',corto:'Automotores',rubro:'0 km',tinta:'#c9d6e2',fondo:'#2b3036',captados:1,esperan:1,seguimiento:8,semana:{escribieron:18,captados:3},dias:[2,2,3,2,4,3,2]}
]};
DATOS.negocios.forEach(n=>n.logo=window.LOGOS[n.id]);
