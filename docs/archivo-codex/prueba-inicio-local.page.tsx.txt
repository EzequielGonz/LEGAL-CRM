import { Inicio3D } from "@/components/inicio/inicio-3d";
import { horaEnBuenosAires, saludoPorHora } from "@/lib/hoy/resumen-hoy";

export default function Prueba() {
  return <><Inicio3D saludoInicial={saludoPorHora(horaEnBuenosAires(new Date()))} />
    <main tabIndex={-1} id="contenido">Hoy</main></>;
}
