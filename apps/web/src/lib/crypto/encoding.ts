export const bytesToBase64 = (
    bytes: Uint8Array
  ): string => {
    let binary = "";
  
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
  
    return btoa(binary);
  };
  
  export const base64ToBytes = (
    base64: string
  ): Uint8Array<ArrayBuffer> => {
    const binary = atob(base64);
  
    const bytes = new Uint8Array(binary.length);
  
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
  
    return bytes;
  };
  
  export const textToBytes = (
    text: string
  ): Uint8Array<ArrayBuffer> => {
    return new TextEncoder().encode(text);
  };
  
  export const bytesToText = (
    bytes: BufferSource
  ): string => {
    return new TextDecoder("utf-8", {
      fatal: true,
    }).decode(bytes);
  };
  
  export const randomBytes = (
    length: number
  ): Uint8Array<ArrayBuffer> => {
    return crypto.getRandomValues(
      new Uint8Array(length)
    );
  };