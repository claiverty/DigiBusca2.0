import { applicationDefault, getApps, initializeApp, type App } from "firebase-admin/app";

/** Firebase continua sendo usado somente para validar o login Google do painel. */
export function obterFirebaseAdminApp(): App {
  const existente = getApps().find((app) => app.name === "[DEFAULT]");
  return existente ?? initializeApp({
    credential: applicationDefault(),
    ...(process.env.FIREBASE_PROJECT_ID?.trim() ? { projectId: process.env.FIREBASE_PROJECT_ID.trim() } : {}),
  });
}
