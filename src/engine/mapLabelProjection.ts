/**
 * Lightweight ref-based bridge between 3D SolarMapScene (useFrame projection)
 * and 2D DOM planet pill buttons in MapHud.
 *
 * Avoids drei <Html> portals (which caused React 19 removeChild errors and
 * dropped labels) while keeping zero setState calls inside useFrame.
 */
export const mapLabelDomRefs: Record<string, HTMLButtonElement | null> = {};

export const mapLabelHoveredId: { current: string | null } = { current: null };
