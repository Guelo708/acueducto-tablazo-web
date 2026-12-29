/** Suscriptores que se muestran: por defecto, solo quienes tienen algo vencido. */
export function filtrarCobros(cobros = [], incluirSinVencer = false) {
  return cobros.filter((c) => incluirSinVencer || Number(c.saldoVencido) > 0)
}

export function seleccionarCobros(cobros = [], excluidos = new Set()) {
  return cobros.filter((c) => !c.motivoNoEnviable && !excluidos.has(c.cedula))
}

/**
 * Envía uno por uno. Se detiene si el operador lo pide o si el servidor avisa
 * de un problema de la cuenta, que haría fallar también a los demás.
 */
export async function enviarLote({ cobros, enviar, alCambiar, debeDetenerse }) {
  const resultados = {}
  let motivoDetencion = ''

  for (const cobro of cobros) {
    if (debeDetenerse()) {
      motivoDetencion = 'Detenido por el operador.'
      break
    }
    alCambiar({ ...resultados, [cobro.cedula]: { estado: 'ENVIANDO' } })
    let detener = false
    try {
      const respuesta = await enviar(cobro.cedula)
      resultados[cobro.cedula] = { estado: respuesta.estado, detalle: respuesta.detalle }
      detener = Boolean(respuesta.detenerLote)
    } catch (err) {
      resultados[cobro.cedula] = {
        estado: 'ERROR',
        detalle: err.message || 'No fue posible enviar el mensaje.',
      }
    }
    alCambiar({ ...resultados })
    if (detener) {
      motivoDetencion = resultados[cobro.cedula].detalle || 'Hay un problema con la cuenta de WhatsApp.'
      break
    }
  }

  return { resultados, motivoDetencion }
}

export function resumirLote(resultados = {}) {
  const estados = Object.values(resultados).map((r) => r.estado)
  const contar = (...buscados) => estados.filter((e) => buscados.includes(e)).length
  return {
    enviados: contar('ENVIADO', 'ENTREGADO', 'LEIDO'),
    simulados: contar('SIMULADO'),
    sinConfirmar: contar('SIN_CONFIRMAR'),
    fallidos: contar('FALLIDO', 'ERROR'),
  }
}
