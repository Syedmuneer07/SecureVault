import type {
    Request,
    Response,
    NextFunction,
  } from "express";
  
  import { adminAuth } from "../services/firebaseAdmin.js";
  
  export const authenticate = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const authHeader = req.headers.authorization;
  
    if (!authHeader || authHeader.length > 8192 || !/^Bearer [^\s,]+$/.test(authHeader)) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }
  
    const token = authHeader.slice(7).trim();
  
    try {
      const decodedToken = await adminAuth.verifyIdToken(
        token,
        true
      );
  
      req.user = decodedToken;
    } catch {
      res.status(401).json({
        success: false,
        message: "Invalid or expired token",
      });
      return;
    }
  
    next();
  };