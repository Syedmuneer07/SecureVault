import { apiRequest } from "../lib/api";

export const syncUserWithBackend = async () => {
  return apiRequest("/users/sync", {
    method: "POST",
  });
};

export const getCurrentUser = async () => {
  return apiRequest("/me");
};