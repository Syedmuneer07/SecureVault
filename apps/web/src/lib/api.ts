import { auth } from "./firebase/auth";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

export const apiRequest = async (
  endpoint: string,
  options: RequestInit = {}
) => {
  await auth.authStateReady();

  const user = auth.currentUser;

  if (!user) {
    throw new Error("Authentication required");
  }

  const token = await user.getIdToken();

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json();
};