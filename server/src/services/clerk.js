// Checks a Clerk session token (the person just signed in with Google on the demo page) and returns
// who they are. Only this server holds CLERK_SECRET_KEY; the browser never sees it.
import { createClerkClient, verifyToken } from '@clerk/backend';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

async function clerkVerifier(token) {
  if (!env.clerkSecretKey) throw new HttpError(503, 'Google sign-in is not set up yet.');
  let claims;
  try {
    claims = await verifyToken(token, { secretKey: env.clerkSecretKey, authorizedParties: [env.clientOrigin] });
  } catch { throw new HttpError(401, 'Google sign-in failed. Please try again.'); }
  const u = await createClerkClient({ secretKey: env.clerkSecretKey }).users.getUser(claims.sub);
  const primary = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId) ?? u.emailAddresses[0];
  const email = primary?.emailAddress?.toLowerCase() ?? null;
  return {
    clerkUserId: u.id, email,
    emailVerified: primary?.verification?.status === 'verified',
    fullName: [u.firstName, u.lastName].filter(Boolean).join(' ') || (email ? email.split('@')[0] : 'Doctor'),
  };
}

let verifier = clerkVerifier;
export const verifyClerkToken = (token) => verifier(token);
/** Tests only: replace the Clerk check with a fake. */
export const setClerkVerifier = (fn) => { verifier = fn ?? clerkVerifier; };
