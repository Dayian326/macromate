import { Request, Response, NextFunction } from "express";

/**
 * Resolves the authenticated user for a request and sets `req.userId`.
 *
 * THIS IS A DEV STUB. It does NOT verify any real identity. It exists so the
 * persistence layer can be built against a real `user_id` today, and so you can
 * simulate multiple accounts in testing by sending an `x-user-id` header.
 *
 * When real auth is wired up (for example Firebase Auth), this is
 * the ONE place that changes: verify the `Authorization: Bearer <idToken>`
 * header with the Firebase Admin SDK and set `req.userId = decoded.uid`. Every
 * route downstream already reads `req.userId`, so nothing else changes.
 *
 *   import { getAuth } from "firebase-admin/auth";
 *   const decoded = await getAuth().verifyIdToken(token);
 *   req.userId = decoded.uid;
 */

// Augment Express's Request so `req.userId` is typed everywhere.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

const DEV_USER_ID = process.env.DEV_USER_ID ?? "dev-user";

export function devAuth(req: Request, _res: Response, next: NextFunction): void {
  // Allow simulating different accounts in testing via a header.
  const headerUser = req.header("x-user-id");
  req.userId = headerUser && headerUser.trim() ? headerUser.trim() : DEV_USER_ID;
  next();
}
