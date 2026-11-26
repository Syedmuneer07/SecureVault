import { apiRequest } from "../lib/firebase/api";

export const syncUserWithBackend = async () => {
  return apiRequest("/users/sync", {
    method: "POST",
  });
};

export const getCurrentUser = async () => {
  return apiRequest("/me");
};