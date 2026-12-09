import { Request, Response, NextFunction } from "express";

// Example middleware - request logger
export const requestLogger = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  console.log(`${req.method} ${req.path} - ${new Date().toISOString()}`);
  next();
};

