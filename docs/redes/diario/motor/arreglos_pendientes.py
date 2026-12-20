#!/usr/bin/env python3
"""Arreglos del motor hechos en una tarea sin push (20/12/2026).

La tarea del 20/12 no pudo subir motor.js ni objetos.js (bloqueo de push; el conector
de GitHub solo sube archivos chicos de texto). Este script aplica esos arreglos sobre
la copia local. Es repetible: si ya están aplicados, no hace nada.

Uso: python3 docs/redes/diario/motor/arreglos_pendientes.py
Cuando una sesión con push lo corra, que suba motor.js y objetos.js y borre este archivo.

1. objetos.js: el folleto sin título salía con el encabezado «PLAN 0 KM» (de Autos)
   en cualquier marca; se vio en un reel de Compara Tu Obra Social. Ahora dice «FOLLETO».
2. motor.js (tituloDe): la palabra en mayúsculas con tilde final se cortaba
   («PREGUNTÁ» → «PREGUNT») porque \\b de JavaScript no toma letras con tilde.
"""
from pathlib import Path

R = Path(__file__).resolve().parent / 'reel'
CAMBIOS = [
    (R / 'objetos.js', "folleto: 'PLAN 0 KM'", "folleto: 'FOLLETO'"),
    (R / 'motor.js',
     r"match(/\b[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9 ]{2,}\b/g)",
     r"match(/(?<![A-Za-zÁÉÍÓÚÑáéíóúñ])[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9 ]{2,}(?![A-Za-zÁÉÍÓÚÑáéíóúñ0-9])/g)"),
]
for f, viejo, nuevo in CAMBIOS:
    s = f.read_text(encoding='utf-8')
    if nuevo in s:
        print(f'{f.name}: ya estaba')
    elif viejo in s:
        f.write_text(s.replace(viejo, nuevo), encoding='utf-8'); print(f'{f.name}: aplicado')
    else:
        print(f'{f.name}: NO ENCONTRADO, revisar a mano')
