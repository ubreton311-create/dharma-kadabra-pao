/**
 * Proveedores de IA para el Cozy de miembro · Fase lógica PR D.
 *
 * Interfaz `AIProvider` con dos implementaciones OpenAI-compatibles:
 * DeepSeek primero (si hay `DEEPSEEK_API_KEY`), luego OpenAI (si hay
 * `OPENAI_API_KEY`). Sin ninguna llave, `resolverProveedor` devuelve
 * `null` y el servicio usa el aviso honesto de degradación — nunca una
 * respuesta simulada.
 *
 * El endpoint legacy `/api/cozy` no usa este módulo: sigue con su propio
 * motor intacto.
 */

export interface MensajeChat {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface RespuestaProveedor {
  content: string;
  provider: string;
  model: string;
}

export interface AIProvider {
  nombre: string;
  modelo: string;
  chat(mensajes: MensajeChat[]): Promise<RespuestaProveedor>;
}

export type TipoErrorProveedor = "no_configurado" | "red" | "http" | "timeout" | "vacio";

export class ErrorProveedor extends Error {
  readonly tipo: TipoErrorProveedor;
  readonly status?: number;
  constructor(tipo: TipoErrorProveedor, mensaje: string, status?: number) {
    super(mensaje);
    this.name = "ErrorProveedor";
    this.tipo = tipo;
    this.status = status;
  }
}

export type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const fetchReal: FetchFn = (url, init) => fetch(url, init) as ReturnType<FetchFn>;

export interface OpcionesProveedorCompatible {
  nombre: string;
  baseUrl: string;
  apiKey: string;
  modelo: string;
  fetchFn?: FetchFn;
  timeoutMs?: number;
  temperature?: number;
}

/** Cliente mínimo compatible con el formato de chat de OpenAI (DeepSeek y OpenAI comparten forma). */
export class ProveedorOpenAICompatible implements AIProvider {
  readonly nombre: string;
  readonly modelo: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchFn: FetchFn;
  private readonly timeoutMs: number;
  private readonly temperature: number;

  constructor(opciones: OpcionesProveedorCompatible) {
    this.nombre = opciones.nombre;
    this.modelo = opciones.modelo;
    this.baseUrl = opciones.baseUrl.replace(/\/+$/, "");
    this.apiKey = opciones.apiKey;
    this.fetchFn = opciones.fetchFn ?? fetchReal;
    this.timeoutMs = opciones.timeoutMs ?? 30000;
    this.temperature = opciones.temperature ?? 0.7;
  }

  async chat(mensajes: MensajeChat[]): Promise<RespuestaProveedor> {
    if (!this.apiKey) {
      throw new ErrorProveedor("no_configurado", `Falta la llave de ${this.nombre}.`);
    }

    const controlador = typeof AbortController !== "undefined" ? new AbortController() : null;
    const temporizador = controlador
      ? setTimeout(() => controlador.abort(), this.timeoutMs)
      : null;

    try {
      const respuesta = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.modelo,
          messages: mensajes,
          temperature: this.temperature,
        }),
        ...(controlador ? { signal: controlador.signal } : {}),
      });

      if (!respuesta.ok) {
        throw new ErrorProveedor("http", `El proveedor respondió ${respuesta.status}.`, respuesta.status);
      }
      const datos = (await respuesta.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      } | null;
      const contenido = datos?.choices?.[0]?.message?.content;
      if (typeof contenido !== "string" || !contenido.trim()) {
        throw new ErrorProveedor("vacio", "El proveedor respondió sin contenido.");
      }
      return { content: contenido.trim(), provider: this.nombre, model: this.modelo };
    } catch (error) {
      if (error instanceof ErrorProveedor) throw error;
      if (controlador?.signal.aborted) {
        throw new ErrorProveedor("timeout", `La respuesta de ${this.nombre} tardó demasiado.`);
      }
      throw new ErrorProveedor("red", `No se pudo contactar a ${this.nombre}.`);
    } finally {
      if (temporizador) clearTimeout(temporizador);
    }
  }
}

export type CozyEnv = Record<string, string | undefined>;

/**
 * Orden de proveedores: DeepSeek → OpenAI → ninguno (degradado honesto).
 * Las variables se leen del entorno del servidor en cada llamada para que
 * los tests puedan inyectarlas.
 */
export function resolverProveedor(
  env: CozyEnv = process.env,
  fetchFn?: FetchFn,
): AIProvider | null {
  const deepseekKey = env.DEEPSEEK_API_KEY?.trim();
  if (deepseekKey) {
    return new ProveedorOpenAICompatible({
      nombre: "deepseek",
      baseUrl: env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com",
      apiKey: deepseekKey,
      modelo: env.DEEPSEEK_MODEL?.trim() || "deepseek-chat",
      ...(fetchFn ? { fetchFn } : {}),
    });
  }
  const openaiKey = env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return new ProveedorOpenAICompatible({
      nombre: "openai",
      baseUrl: "https://api.openai.com/v1",
      apiKey: openaiKey,
      modelo: env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      ...(fetchFn ? { fetchFn } : {}),
    });
  }
  return null;
}
