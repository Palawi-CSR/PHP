/**
 * The Gate Register is a separate tool (../gate-register) on its own address.
 * Set VITE_GATE_REGISTER_URL in the shared .env to its public URL; in development it
 * defaults to the Gate Register's dev server. Empty in a production build without it: no link.
 */
export const GATE_REGISTER_URL: string =
  import.meta.env.VITE_GATE_REGISTER_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '');

export const openGateRegister = () => {
  if (GATE_REGISTER_URL) window.open(GATE_REGISTER_URL, '_blank', 'noopener');
};
