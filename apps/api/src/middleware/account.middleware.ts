import type {
    Request,
    Response,
    NextFunction,
  } from "express";
  
  import { User } from "../models/user.model.js";
  
  export const requireActiveAccount = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
  
        return;
      }
  
      const user = await User.findOne({
        firebaseUid: req.user.uid,
      })
        .select(
          "_id firebaseUid role status vaultInitialized"
        )
        .lean();
  
      if (!user) {
        res.status(404).json({
          success: false,
          message: "User profile not found",
          code: "USER_NOT_SYNCHRONIZED",
        });
  
        return;
      }
  
      if (user.status !== "active") {
        res.status(403).json({
          success: false,
          message: "Account is suspended",
          code: "ACCOUNT_SUSPENDED",
        });
  
        return;
      }
  
      req.appUser = {
        id: user._id.toString(),
        firebaseUid: user.firebaseUid,
        role: user.role,
        status: user.status,
        vaultInitialized: user.vaultInitialized,
      };
  
      next();
    } catch {
      res.status(500).json({
        success: false,
        message: "Unable to verify account status",
      });
    }
  };
  
  export const requireInitializedVault = (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.appUser) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
  
      return;
    }
  
    if (!req.appUser.vaultInitialized) {
      res.status(409).json({
        success: false,
        message: "Vault has not been initialized",
        code: "VAULT_NOT_INITIALIZED",
      });
  
      return;
    }
  
    next();
  };