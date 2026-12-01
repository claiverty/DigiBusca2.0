"use client";

import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

export function obterFirebaseAuth() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim(),
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim(),
  };
  if (Object.values(config).some((valor) => !valor)) {
    throw new Error("O login Google ainda não foi configurado no ambiente.");
  }

  const app = getApps().find((item) => item.name === "digibusca-web-auth")
    ?? initializeApp(config, "digibusca-web-auth");
  return getAuth(app);
}
