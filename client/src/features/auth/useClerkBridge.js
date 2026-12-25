import { useEffect, useRef, useState } from 'react';
import { useAuth as useClerkAuth, useClerk } from '@clerk/react';
import { useAuth } from './AuthContext.jsx';
import { errorMessage } from '../../services/api.js';

// Once Clerk has signed the person in (email code verified, or Google), swap Clerk's session for a normal
// Clinq session (the server creates a free demo clinic the first time) and sign out of Clerk again.
export function useClerkBridge(onError) {
  const { isLoaded, isSignedIn, getToken } = useClerkAuth();
  const clerk = useClerk();
  const { loginWithGoogle } = useAuth();
  const busy = useRef(false);
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn || busy.current) return;
    busy.current = true; setWorking(true);
    (async () => {
      try { await loginWithGoogle(await getToken()); }
      catch (e) { onError(errorMessage(e)); }
      finally { await clerk.signOut().catch(() => {}); busy.current = false; setWorking(false); }
    })();
  }, [isLoaded, isSignedIn, getToken, loginWithGoogle, clerk, onError]);

  return { isLoaded, working };
}

// Clerk's forms in Clinq colours.
export const clerkLook = {
  variables: { colorPrimary: '#173d6c', borderRadius: '10px', fontFamily: 'inherit' },
  // inline styles, so they win over Clerk's own card styling: the form sits flat inside our card
  elements: {
    rootBox: { width: '100%' },
    cardBox: { width: '100%', maxWidth: '100%', boxShadow: 'none', border: 'none', borderRadius: 0, overflow: 'visible' },
    card: { boxShadow: 'none', border: 'none', padding: '4px', margin: '-4px', background: 'transparent', overflow: 'visible' },   // room for input borders and the focus ring
    header: { display: 'none' },
    footer: { display: 'none' },
  },
};
