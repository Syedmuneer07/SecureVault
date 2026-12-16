import { z } from "zod";

// Avoid dynamic code generation and its capability probe under strict CSP.
z.config({ jitless: true });
