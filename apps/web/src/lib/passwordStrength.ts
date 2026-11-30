import {
    zxcvbn,
    zxcvbnOptions,
  } from "@zxcvbn-ts/core";
  
  import {
    adjacencyGraphs,
    dictionary as commonDictionary,
  } from "@zxcvbn-ts/language-common";
  
  import {
    dictionary as englishDictionary,
    translations,
  } from "@zxcvbn-ts/language-en";
  
  zxcvbnOptions.setOptions({
    translations,
    graphs: adjacencyGraphs,
    dictionary: {
      ...commonDictionary,
      ...englishDictionary,
    },
  });
  
  export const MIN_MASTER_PASSWORD_LENGTH = 16;
  export const MAX_MASTER_PASSWORD_LENGTH = 128;
  export const MIN_PASSWORD_SCORE = 3;
  
  export const evaluatePassword = (
    password: string,
    userInputs: string[] = []
  ) => {
    return zxcvbn(
      password.slice(0, MAX_MASTER_PASSWORD_LENGTH),
      userInputs
    );
  };
  
  export const validateMasterPassword = (
    password: string,
    confirmPassword: string,
    userInputs: string[] = []
  ): string | null => {
    if (password.length < MIN_MASTER_PASSWORD_LENGTH) {
      return "Use at least 16 characters.";
    }
  
    if (password.length > MAX_MASTER_PASSWORD_LENGTH) {
      return "Password cannot exceed 128 characters.";
    }
  
    if (password !== confirmPassword) {
      return "Passwords do not match.";
    }
  
    const result = evaluatePassword(password, userInputs);
  
    if (result.score < MIN_PASSWORD_SCORE) {
      return "Choose a stronger, less predictable password.";
    }
  
    return null;
  };