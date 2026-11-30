import type {
    Request,
    Response,
    NextFunction,
  } from "express";
  
  import type { ZodType } from "zod";
  
  export const validateBody = (schema: ZodType) => {
    return (
      req: Request,
      res: Response,
      next: NextFunction
    ): void => {
      const result = schema.safeParse(req.body);
  
      if (!result.success) {
        res.status(400).json({
          success: false,
  
          message: "Request validation failed",
  
          errors: result.error.issues.map((issue) => ({
            field: issue.path.join("."),
            code: issue.code,
          })),
        });
  
        return;
      }
  
      req.body = result.data;
  
      next();
    };
  };