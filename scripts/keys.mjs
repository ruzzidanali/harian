// Makes the secret values for Vercel. They are created on your PC and sent nowhere.
import { randomBytes } from "node:crypto";
import { generateVAPIDKeys } from "web-push";

const secret = (bytes) => randomBytes(bytes).toString("base64url");
const { publicKey, privateKey } = generateVAPIDKeys();
console.log(`
Copy these into Vercel (Settings, Environment Variables, Production only).
Save them in your password manager too. SETUP_CODE is how you get back in with a new phone.

SESSION_SECRET=${secret(48)}
SETUP_CODE=${secret(18)}
REMIND_SECRET=${secret(32)}
VAPID_PUBLIC_KEY=${publicKey}
VAPID_PRIVATE_KEY=${privateKey}
`);
