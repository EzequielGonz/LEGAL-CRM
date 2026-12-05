import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BOT_MAX_CAMPOS,
  claveDeColumna,
  datosDelExcel,
  datosExcelParaBot,
  esColumnaVacia,
  etiquetaDeColumna,
  filasDelRubro,
  grupoDeColumna,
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

test("excel: las columnas sin título y las celdas vacías no se muestran", () => {
  assert.equal(esColumnaVacia("__EMPTY"), true);
  assert.equal(esColumnaVacia("__EMPTY_692"), true);
  assert.equal(esColumnaVacia("EMPTY"), false);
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
  assert.ok(!todos.some((x) => x.clave.startsWith("empty") || x.clave === "detalle"));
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
  assert.deepEqual(filasDelRubro([{ base: "sin área", fecha: null, raw_data: {} }], "civil"), []);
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
