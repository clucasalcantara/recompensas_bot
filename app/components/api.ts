export class ApiError extends Error {
  auth: boolean;

  constructor(message: string, auth: boolean) {
    super(message);
    this.auth = auth;
  }
}

export async function api<T>(op: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/web?op=${op}`, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(28_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ApiError("Demorou demais.", false);
    }
    throw error;
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(data.error || "Não deu.", res.status === 401);
  return data as T;
}
