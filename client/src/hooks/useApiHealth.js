import { useEffect, useState } from 'react';
import { api } from '../services/api.js';

export function useApiHealth() {
  const [state, setState] = useState({ loading: true, ok: false, database: null });
  useEffect(() => {
    let cancelled = false;
    api.get('/health')
      .then((r) => !cancelled && setState({ loading: false, ok: true, database: r.data.database }))
      .catch(() => !cancelled && setState({ loading: false, ok: false, database: 'down' }));
    return () => { cancelled = true; };
  }, []);
  return state;
}
