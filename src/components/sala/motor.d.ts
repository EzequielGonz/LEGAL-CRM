import type { NegocioSala, RespuestaPared } from "@/lib/portada/sala";

export type Vista = number[];
export interface Motor {
  /** null cuando no hay 3D. */
  sala: null | {
    vista: { general(): Vista; afuera(): Vista; pared(): Vista; puesto(i: number): Vista };
    ir(vista: () => Vista, ms?: number): Promise<void>;
    anclas: HTMLElement[];
    ponerHora(hora: number): void;
    luz(valor: number, ya?: boolean): void;
    correr(x: number, y?: number): void;
    pensar(si: boolean): void;
    cadaCuadro(f: (t: number) => void): void;
    /** Avisa una vez si el equipo queda por debajo de 5 cuadros por segundo. */
    siSeTraba(f: () => void): void;
    repintar(): void;
    pausar(si: boolean): void;
    quieto(si: boolean): void;
  };
  Pared: { hoy(): void; pensando(t: number): void; respuesta(r: RespuestaPared): void };
  Puesto: { dibujar(i: number, resaltado: boolean): void };
  /** La pared y las cuatro bandejas. */
  pantallas: HTMLCanvasElement[];
}
export interface OpcionesMotor {
  negocios: NegocioSala[];
  logos: HTMLImageElement[];
  /** Familia de letra, como la entiende un canvas. */
  letra: string;
  nodos: { stage: HTMLCanvasElement; mundo: HTMLElement };
  senal: AbortSignal;
  alAvanzar?: (paso: number) => void;
}
export function montarMotor(op: OpcionesMotor): Promise<Motor>;
export function soloPantallas(op: Pick<OpcionesMotor, "negocios" | "logos" | "letra" | "senal">): Motor;
