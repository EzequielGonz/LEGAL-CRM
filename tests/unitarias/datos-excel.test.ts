import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOT_MAX_CAMPOS,
  claveDeColumna,
  datosDelExcel,
  datosExcelParaBot,
  esColumnaVacia,
  esDatoIdentificatorio,
  etiquetaDeColumna,
  filasDelRubro,
  grupoDeColumna,
  numeroDeColumnaSinTitulo,
  taparDatosEnTexto,
  valorDeCelda,
} from "@/lib/bases/datos-excel";

// Filas ficticias: ningún dato es de una persona real.
const filaVieja = {
  base: "Base demo marzo",
  area: "civil",
  fecha: "2026-03-01T10:00:00Z",
  raw_data: {
    "APELIDO Y NOMBRE": "PERSONA DEMO",
    "FECHA DE NACMIENTO": "01/01/1990",
    "MOVIL 1": "1100000000",
    LOCALIDAD: "Ciudad Demo",
    ACCIDENTE: "In itinere",
    ASEGURADORA: "Aseguradora Demo",
    __EMPTY: "basura",
    __EMPTY_3: "",
    DETALLE: "   ",
  },
};
const filaNueva = {
  base: "Base demo junio",
  area: "penal",
  fecha: "2026-06-01T10:00:00Z",
  raw_data: { LOCALIDAD: "Otra Ciudad", LESION: "Rodilla", "MOVIL 2": "1100000001", ASEGURADORA: "aseguradora demo", Observaciones: "Llamar de tarde", Vendedor: "Equipo demo" },
};

test("excel: claves y rótulos legibles, con los errores de tipeo corregidos", () => {
  assert.equal(claveDeColumna("FECHA DE NACMIENTO"), "fecha_de_nacimiento");
  assert.equal(etiquetaDeColumna("FECHA DE NACMIENTO"), "Fecha de nacimiento");
  assert.equal(etiquetaDeColumna("APELIDO Y NOMBRE"), "Apellido y nombre");
  assert.equal(etiquetaDeColumna("MOVIL 2"), "Móvil 2");
  assert.equal(etiquetaDeColumna("CODIGO POSTAL"), "Código postal");
  assert.equal(etiquetaDeColumna("anio_nac"), "Año nacimiento");
  assert.equal(etiquetaDeColumna("CUIL"), "CUIL");
});

test("excel: las columnas sin título se reconocen y se rotulan; las celdas vacías no cuentan", () => {
  assert.equal(esColumnaVacia("__EMPTY"), true);
  assert.equal(esColumnaVacia("__EMPTY_692"), true);
  assert.equal(esColumnaVacia("EMPTY"), false);
  assert.equal(numeroDeColumnaSinTitulo("__EMPTY"), 1);
  assert.equal(numeroDeColumnaSinTitulo("__EMPTY_1"), 2);
  assert.equal(numeroDeColumnaSinTitulo("__EMPTY_3"), 4);
  assert.equal(numeroDeColumnaSinTitulo("LOCALIDAD"), null);
  assert.equal(etiquetaDeColumna("__EMPTY"), "Columna sin título 1");
  assert.equal(etiquetaDeColumna("__EMPTY_1"), "Columna sin título 2");
  assert.equal(claveDeColumna("__EMPTY_1"), "columna_sin_titulo_2");
  assert.equal(grupoDeColumna("__EMPTY_1"), "otros");
  assert.equal(valorDeCelda("  "), null);
  assert.equal(valorDeCelda("-"), null);
  assert.equal(valorDeCelda("S/D"), null);
  assert.equal(valorDeCelda(0), "0");
  assert.equal(valorDeCelda("  dos  palabras "), "dos palabras");
});

test("excel: cada columna va a su grupo", () => {
  assert.equal(grupoDeColumna("MOVIL 3"), "contacto");
  assert.equal(grupoDeColumna("email"), "contacto");
  assert.equal(grupoDeColumna("FECHA DE NACMIENTO"), "persona");
  assert.equal(grupoDeColumna("anio_nac"), "persona");
  assert.equal(grupoDeColumna("SEXO"), "persona");
  assert.equal(grupoDeColumna("CODIGO POSTAL"), "ubicacion");
  assert.equal(grupoDeColumna("PROVINCIA"), "ubicacion");
  assert.equal(grupoDeColumna("ACCIDENTE"), "caso");
  assert.equal(grupoDeColumna("Marca"), "caso");
  assert.equal(grupoDeColumna("Año"), "caso");
  assert.equal(grupoDeColumna("Campo raro"), "otros");
});

test("excel: une todas las filas, gana la base más nueva y la otra queda a la vista", () => {
  const d = datosDelExcel([filaVieja, filaNueva]);
  assert.deepEqual(d.bases, ["Base demo junio", "Base demo marzo"]);
  const todos = d.grupos.flatMap((g) => g.datos);
  const loc = todos.find((x) => x.clave === "localidad")!;
  assert.equal(loc.valor, "Otra Ciudad");
  assert.equal(loc.base, "Base demo junio");
  assert.deepEqual(loc.otros, [{ valor: "Ciudad Demo", base: "Base demo marzo" }]);
  // Mismo valor con otras mayúsculas: no se repite.
  assert.deepEqual(todos.find((x) => x.clave === "aseguradora")!.otros, []);
  // Nada escondido: nombre, nacimiento y teléfonos también se ven.
  for (const clave of ["apellido_y_nombre", "fecha_de_nacimiento", "movil_1", "movil_2", "lesion", "observaciones"]) {
    assert.ok(todos.some((x) => x.clave === clave), `falta ${clave}`);
  }
  // La columna sin título con dato se muestra en «Otros datos»; la vacía y la celda en blanco, no.
  const sinTitulo = todos.find((x) => x.clave === "columna_sin_titulo_1")!;
  assert.ok(sinTitulo, "falta la columna sin título con dato");
  assert.equal(sinTitulo.etiqueta, "Columna sin título 1");
  assert.equal(sinTitulo.valor, "basura");
  assert.ok(d.grupos.find((g) => g.grupo === "otros")!.datos.some((x) => x.clave === "columna_sin_titulo_1"));
  assert.ok(!todos.some((x) => x.clave === "columna_sin_titulo_4" || x.clave === "detalle"));
  assert.equal(d.total, todos.length);
  // Grupos en orden fijo.
  assert.deepEqual(
    d.grupos.map((g) => g.grupo),
    ["persona", "contacto", "ubicacion", "caso", "otros"]
  );
});

test("excel: sin filas o con datos rotos no falla", () => {
  assert.deepEqual(datosDelExcel(null), { grupos: [], total: 0, bases: [] });
  assert.equal(datosDelExcel([{ base: "x", fecha: null, raw_data: "texto" }]).total, 0);
  assert.equal(datosDelExcel([{ base: "x", fecha: null, raw_data: [1, 2] }]).total, 0);
});

test("excel: solo filas de bases del mismo rubro (Civil y Penal son Jurídico)", () => {
  const otra = { base: "Base autos", area: "agencia_0km", fecha: null, raw_data: { Marca: "Demo" } };
  assert.equal(filasDelRubro([filaVieja, filaNueva, otra], "civil").length, 2);
  assert.deepEqual(filasDelRubro([filaVieja, filaNueva, otra], "agencia_0km"), [otra]);
  assert.deepEqual(filasDelRubro([filaVieja], "desconocida"), []);
  assert.deepEqual(filasDelRubro([{ base: "sin área", fecha: null, raw_data: {} } as { area?: string | null }], "civil"), []);
});

test("excel al bot: sin teléfonos, nombres, documentos ni domicilio; salud marcada", () => {
  const texto = datosExcelParaBot([
    filaVieja,
    filaNueva,
    { base: "b", area: "civil", fecha: "2026-01-01T00:00:00Z", raw_data: { DNI: "00000000", DOMICILIO: "Calle Demo 123", NUMERO: "123", email: "demo@ejemplo.com", PROVINCIA: "Provincia Demo" } },
  ])!;
  assert.ok(texto);
  assert.match(texto, /Localidad: Otra Ciudad/);
  assert.match(texto, /Accidente: In itinere/);
  assert.match(texto, /Provincia: Provincia Demo/);
  assert.match(texto, /Lesión: Rodilla \(dato de salud/);
  for (const prohibido of ["1100000000", "1100000001", "PERSONA DEMO", "00000000", "Calle Demo", "demo@ejemplo.com", "01/01/1990"]) {
    assert.ok(!texto.includes(prohibido), `no debería ir ${prohibido}`);
  }
});

test("excel al bot: con tope de campos y de largo", () => {
  const raw: Record<string, string> = {};
  for (let i = 0; i < 40; i++) raw[`Campo ${i}`] = `valor ${i} ${"x".repeat(300)}`;
  const texto = datosExcelParaBot([{ base: "b", area: "marketing", fecha: null, raw_data: raw }])!;
  const lineas = texto.split("\n");
  assert.ok(lineas.length <= BOT_MAX_CAMPOS);
  assert.ok(texto.length <= 1700);
  assert.ok(lineas.every((l) => l.length < 200));
  assert.equal(datosExcelParaBot([]), null);
  assert.equal(datosExcelParaBot([{ base: "b", fecha: null, raw_data: { "MOVIL 1": "1100000000" } }]), null);
});

test("excel al bot: fecha de nacimiento, afiliado, credencial y terceros no van", () => {
  for (const titulo of [
    "Fecha nac",
    "F. NAC.",
    "FNAC",
    "anio_nac",
    "N° AFILIADO",
    "Nro afiliado",
    "CREDENCIAL",
    "Legajo",
    "Expediente",
    "Titular",
    "Familiar a cargo",
    "Cónyuge",
    "Hijo",
    "Nombre de la madre",
    "Padre",
    "Responsable",
    "Referente",
  ]) {
    assert.equal(esDatoIdentificatorio(titulo), true, `debería quedar afuera: ${titulo}`);
  }
  for (const titulo of ["Localidad", "Plan", "Obra social", "Accidente", "Nacionalidad", "Edad", "Marca"]) {
    assert.equal(esDatoIdentificatorio(titulo), false, `debería ir: ${titulo}`);
  }
  const texto = datosExcelParaBot([
    {
      base: "Base demo coberturas",
      area: "coberturas_medicas",
      fecha: "2026-05-01T00:00:00Z",
      raw_data: {
        "Fecha nac": "02/02/1980",
        "F. NAC.": "03/03/1981",
        "N° AFILIADO": "123456789/01",
        CREDENCIAL: "AB-998877",
        Titular: "TITULAR DEMO",
        "Familiar a cargo": "FAMILIAR DEMO",
        "Obra social": "Obra Demo",
        Observaciones: "Llamar a su hija Maria 1144445555 o a demo.contacto@ejemplo.com, tiene 3 hijos y 45 años",
        __EMPTY: "1155556666",
      },
    },
  ])!;
  assert.ok(texto);
  assert.match(texto, /Obra social: Obra Demo/);
  assert.match(texto, /Observaciones: Llamar a su hija Maria \[número\] o a \[correo\], tiene 3 hijos y 45 años/);
  for (const prohibido of ["02/02/1980", "03/03/1981", "123456789", "AB-998877", "TITULAR DEMO", "FAMILIAR DEMO", "1144445555", "demo.contacto@ejemplo.com", "1155556666", "sin título"]) {
    assert.ok(!texto.includes(prohibido), `no debería ir ${prohibido}`);
  }
});

test("excel al bot: se tapan números largos y correos, los cortos quedan", () => {
  assert.equal(taparDatosEnTexto("cel 11 4444-5555"), "cel [número]");
  assert.equal(taparDatosEnTexto("+54 9 11 4444 5555"), "[número]");
  assert.equal(taparDatosEnTexto("DNI 30123456 y CUIL 20-30123456-7"), "DNI [número] y CUIL [número]");
  assert.equal(taparDatosEnTexto("mail: demo@ejemplo.com.ar."), "mail: [correo].");
  assert.equal(taparDatosEnTexto("Modelo 2021, 45000 km, 3 cuotas"), "Modelo 2021, 45000 km, 3 cuotas");
  assert.equal(taparDatosEnTexto("Período 2020 - 2021"), "Período 2020 - 2021");
  assert.equal(taparDatosEnTexto(""), "");
});

test("excel al bot (10/12): DNI y teléfono con puntos, columna «Doc» y terceros quedan afuera", () => {
  assert.equal(taparDatosEnTexto("DNI 31.222.333"), "DNI [número]");
  assert.equal(taparDatosEnTexto("tel 11.4444.5555"), "tel [número]");
  assert.equal(taparDatosEnTexto("exp 1234/2025-1"), "exp [número]");
  assert.equal(taparDatosEnTexto("Modelo 2021, 45000 km, 3 cuotas"), "Modelo 2021, 45000 km, 3 cuotas");
  for (const titulo of ["Doc", "Hermano", "Pareja", "Abuela", "Concubino", "Empleador", "Nieto", "Sobrina", "Suegra", "Cuñado", "Tío", "Prima", "Novia", "Vecino"]) {
    assert.equal(esDatoIdentificatorio(titulo), true, `debería quedar afuera: ${titulo}`);
  }
  for (const titulo of ["Tipo de cobertura", "Primera consulta", "Doctor tratante"]) {
    // «Primera consulta» y «Tipo» no son terceros; «Doctor» tampoco es documento.
    assert.equal(esDatoIdentificatorio(titulo), false, `debería ir: ${titulo}`);
  }
  const texto = datosExcelParaBot([
    {
      base: "Base demo",
      area: "civil",
      fecha: "2026-05-01T00:00:00Z",
      raw_data: {
        Doc: "30.123.456",
        Hermano: "Pedro Demo",
        Pareja: "Ana Demo",
        Accidente: "Choque en moto",
        Observaciones: "DNI 31.222.333, tel 11.4444.5555",
      },
    },
  ])!;
  assert.match(texto, /Accidente: Choque en moto/);
  for (const prohibido of ["30.123.456", "Pedro Demo", "Ana Demo", "31.222.333", "11.4444.5555"]) {
    assert.ok(!texto.includes(prohibido), `no debería ir ${prohibido}`);
  }
});
