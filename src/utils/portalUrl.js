/**
 * Dirección pública del sistema para enlaces y códigos QR que recibe el
 * suscriptor. Sin VITE_PUBLIC_PORTAL_URL se usa la dirección actual, que en el
 * computador de la Junta sería localhost y no le abriría a nadie más.
 */
export function obtenerUrlPublica() {
  const configurada = import.meta.env?.VITE_PUBLIC_PORTAL_URL
  return (configurada || window.location.origin).replace(/\/+$/, '')
}
