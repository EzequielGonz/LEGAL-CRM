/** Los conectores piden la respuesta por partes: el doble manda lo mismo en un solo pedazo. */
export async function porPartesGemini(r: Response): Promise<Response> {
  return r.ok ? new Response(`data: ${await r.text()}\n\n`, { status: 200, headers: { "content-type": "text/event-stream" } }) : r;
}

export async function porPartesClaude(r: Response): Promise<Response> {
  if (!r.ok) return r;
  const m = await r.json();
  const eventos: { type: string; [k: string]: unknown }[] = [{ type: "message_start", message: { ...m, content: [], stop_reason: null, usage: { ...m.usage, output_tokens: 0 } } }];
  (m.content as any[]).forEach((b, index) => {
    const esTexto = b.type === "text";
    eventos.push({ type: "content_block_start", index, content_block: esTexto ? { type: "text", text: "" } : { ...b, input: {} } });
    eventos.push({ type: "content_block_delta", index, delta: esTexto ? { type: "text_delta", text: b.text } : { type: "input_json_delta", partial_json: JSON.stringify(b.input) } });
    eventos.push({ type: "content_block_stop", index });
  });
  eventos.push({ type: "message_delta", delta: { stop_reason: m.stop_reason, stop_sequence: null }, usage: { output_tokens: m.usage.output_tokens } }, { type: "message_stop" });
  return new Response(eventos.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { status: 200, headers: { "content-type": "text/event-stream" } });
}
