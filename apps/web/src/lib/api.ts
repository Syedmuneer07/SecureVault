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
  await auth.authStateReady();

  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required");
  }

  if (
    expectedUid &&
    user.uid !== expectedUid
  ) {
    throw new Error("Account session changed");
  }

  const token = await user.getIdToken();

  if (auth.currentUser?.uid !== user.uid) {
    throw new Error("Account session changed");
  }

  const headers = new Headers(options.headers);

  headers.set(
    "Authorization",
    `Bearer ${token}`
  );

  const response = await fetch(
    `${BASE_URL}${endpoint}`,
    {
      ...options,
      headers,
      cache: "no-store",
    }
  );

  if (auth.currentUser?.uid !== user.uid) {
    throw new Error("Account session changed");
  }

  const data = await response
    .json()
    .catch(() => null);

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