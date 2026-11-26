import type { Request, Response } from "express";
import { syncUser } from "../services/user.service.js";
import { User } from "../models/user.model.js";

export const synchronizeUser = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const user = await syncUser(req.user);

    if (!user) {
      throw new Error("User synchronization failed");
    }

    if (user.status !== "active") {
      res.status(403).json({
        success: false,
        message: "Account is suspended",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "User synchronized successfully",
      user,
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to synchronize user",
    });
  }
};

export const getCurrentUser = async (
  req: Request,
  res: Response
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
    });

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User profile not found",
      });
      return;
    }

    if (user.status !== "active") {
      res.status(403).json({
        success: false,
        message: "Account is suspended",
      });
      return;
    }

    res.status(200).json({
      success: true,
      user,
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to fetch user",
    });
  }
};