import "./jarvis-aparato.css";

/** La cara de Jarvis: una lente con aro de bronce. Es decorativa; lo que está haciendo se dice con texto al lado. */
export function Lente({ piensa = false, className = "" }: { piensa?: boolean; className?: string }) {
  return <span aria-hidden="true" className={`ja-lente ${piensa ? "ja-lente--piensa" : ""} ${className}`.trim()} />;
}
