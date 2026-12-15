import { authSession } from "./security/authSession";
import { auth } from "./firebase/auth";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

export class ApiError extends Error {
  readonly status: number;

  readonly code?: string;

  constructor(
    status: number,
    message: string,
    code?: string
  ) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export const apiRequest = async (
  endpoint: string,
  options: RequestInit = {},
  expectedUid?: string
) => {
  const generation = authSession.generation;
  const user = auth.currentUser;
  if (!user || (expectedUid !== undefined && user.uid !== expectedUid)) {
    throw new Error("Authentication required");
  }

  const signal = options.signal
    ? AbortSignal.any([authSession.signal, options.signal])
    : authSession.signal;
  const check = () => {
    signal.throwIfAborted();
    if (!authSession.matches(auth.currentUser, generation)) {
      throw new DOMException("Account session changed", "AbortError");
    }
  };

  // Only the Firebase observer can establish a request generation.
  check();
  const token = await user.getIdToken();
  check();

  const headers = new Headers(options.headers);

  headers.set(
    "Authorization",
    `Bearer ${token}`
  );

  const response = await fetch(
    `${BASE_URL}${endpoint}`,
    {
      ...options,
      signal,
      headers,
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    }
  );

  check();

  const data = await response
    .json()
    .catch(() => null);

  check();

  if (!response.ok) {
    throw new ApiError(
      response.status,
      `Request failed: ${response.status}`,
      typeof data?.code === "string"
        ? data.code
        : undefined
    );
  }

  if (!data) {
    throw new Error("Invalid API response");
  }

  return data;
};