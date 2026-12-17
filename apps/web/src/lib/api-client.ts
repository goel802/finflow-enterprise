export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export class ApiClientError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
  }
}

const DEFAULT_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api/v1";

/**
 * Lightweight typed HTTP client for future Express API integration.
 */
export const apiClient = {
  async get<T>(
    path: string,
    options?: { signal?: AbortSignal; headers?: Record<string, string> }
  ): Promise<T> {
    const response = await fetch(`${DEFAULT_API_BASE_URL}${path}`, {
      method: "GET",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
      signal: options?.signal,
    });

    const payload = (await response.json()) as ApiResponse<T>;

    if (!response.ok || !payload.success) {
      throw new ApiClientError(
        payload.message ?? "Request failed",
        response.status
      );
    }

    return payload.data;
  },
};
