import type { NextFunction, Request, Response } from "express";
import type { ZodSchema } from "zod";
import { AppError } from "../utils/errors.js";

type RequestPart = "body" | "query" | "params";

export function validate(schema: ZodSchema, part: RequestPart = "body") {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      return next(
        new AppError(400, "VALIDATION_ERROR", "Please check your input fields.", {
          fields: result.error.flatten().fieldErrors,
        }),
      );
    }
    req[part] = result.data;
    return next();
  };
}
