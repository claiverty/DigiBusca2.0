#!/usr/bin/env node
/**
 * npm run senha — troca a senha de um usuário direto no Cloud Firestore.
 * Para quando você esqueceu a senha e o e-mail ainda não está configurado.
 */
import { randomBytes, scryptSync } from "node:crypto";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import path from "node:path";
import readline from "node:readline/promises";

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
process.chdir(raiz);
try { process.loadEnvFile(); } catch { /* sem .env */ }

const app = getApps().find((x) => x.name === "[DEFAULT]") ?? initializeApp({
  credential: applicationDefault(),
  ...(process.env.FIREBASE_PROJECT_ID ? { projectId: process.env.FIREBASE_PROJECT_ID } : {}),
});
const banco = getFirestore(app);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const email = (await rl.question("E-mail da conta: ")).trim().toLowerCase();
const senha = await rl.question("Senha nova (8+ caracteres): ");
rl.close();
if (senha.length < 8) {
  console.error("Senha curta demais.");
  process.exit(1);
}
const salt = randomBytes(16);
const hash = `scrypt.${salt.toString("base64url")}.${scryptSync(senha.normalize("NFKC"), salt, 64).toString("base64url")}`;

const usuarios = await banco.collection("usuarios").where("email", "==", email).limit(1).get();
if (!usuarios.empty) {
  await usuarios.docs[0].ref.update({ senhaHash: hash, versaoSessao: FieldValue.increment(1) });
}
console.log(!usuarios.empty ? "Senha trocada. Entre com a nova." : "Nenhum usuário com esse e-mail.");
