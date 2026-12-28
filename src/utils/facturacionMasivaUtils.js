export const MAX_PERIODOS_RANGO = 120

export const NOMBRES_MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

export const NOMBRES_MESES_CORTOS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

function normalizarCodigoPredio(codigo) {
  return String(codigo ?? '').trim().toUpperCase()
}

function toPeriodoIndex(mes, anio) {
  return Number(anio) * 12 + (Number(mes) - 1)
}

function fromPeriodoIndex(index) {
  const anio = Math.floor(index / 12)
  const mes = (index % 12) + 1
  return { mes, anio }
}

function clavePeriodo(mes, anio) {
  return `${Number(anio)}-${String(Number(mes)).padStart(2, '0')}`
}

function ultimoDiaDelMesIso(mes, anio) {
  const ultimoDia = new Date(Date.UTC(Number(anio), Number(mes), 0)).getUTCDate()
  return `${Number(anio)}-${String(Number(mes)).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`
}

function primerDiaDelMesIso(mes, anio) {
  return `${Number(anio)}-${String(Number(mes)).padStart(2, '0')}-01`
}

function normalizarFechaIso(value) {
  if (!value) return ''
  const match = String(value).match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : ''
}

export function extraerPeriodoDesdeFechaIso(value) {
  const fechaIso = normalizarFechaIso(value)
  if (!fechaIso) return null

  const [, anioStr, mesStr] = fechaIso.match(/^(\d{4})-(\d{2})-(\d{2})$/) || []
  const anio = Number(anioStr)
  const mes = Number(mesStr)

  if (!Number.isInteger(anio) || anio <= 0 || !Number.isInteger(mes) || mes < 1 || mes > 12) {
    return null
  }

  return { anio, mes, fechaIso }
}

/**
 * Resuelve el mes/año de inicio de facturación de un predio usando
 * fechaInicioFacturacion y, como respaldo, fechaCreacion (igual que el backend).
 */
export function obtenerInicioFacturacionPredio(predio) {
  if (!predio) return null

  const desdeCampo = extraerPeriodoDesdeFechaIso(predio.fechaInicioFacturacion)
  if (desdeCampo) {
    return { ...desdeCampo, origen: 'fechaInicioFacturacion' }
  }

  const desdeCreacion = extraerPeriodoDesdeFechaIso(predio.fechaCreacion)
  if (desdeCreacion) {
    return { ...desdeCreacion, origen: 'fechaCreacion' }
  }

  return null
}

export function esPeriodoAnteriorAlInicioFacturacion(inicioFacturacion, mes, anio) {
  if (!inicioFacturacion) return false
  return toPeriodoIndex(mes, anio) < toPeriodoIndex(inicioFacturacion.mes, inicioFacturacion.anio)
}

/**
 * Rango desde el inicio de facturación del predio hasta el mes de hoyIso
 * (YYYY-MM-DD). Devuelve null si el predio aún no empieza a facturar.
 */
export function obtenerRangoDesdeInicio(predio, hoyIso) {
  const inicio = obtenerInicioFacturacionPredio(predio)
  const actual = extraerPeriodoDesdeFechaIso(hoyIso)
  if (!inicio || !actual) return null
  if (esPeriodoAnteriorAlInicioFacturacion(inicio, actual.mes, actual.anio)) return null
  return {
    mesInicio: inicio.mes,
    anioInicio: inicio.anio,
    mesFin: actual.mes,
    anioFin: actual.anio,
  }
}

/**
 * Rango desde el inicio de facturación más antiguo de los predios hasta el mes
 * de hoyIso. Si supera el máximo por lote, conserva los meses más recientes y
 * lo indica en `recortado`. Devuelve null si ningún predio factura todavía.
 */
export function obtenerRangoDesdePrimerInicio(predios, hoyIso) {
  const rangos = (Array.isArray(predios) ? predios : [])
    .map((predio) => obtenerRangoDesdeInicio(predio, hoyIso))
    .filter(Boolean)
  if (rangos.length === 0) return null

  const { mesFin, anioFin } = rangos[0]
  const primero = Math.min(
    ...rangos.map((r) => toPeriodoIndex(r.mesInicio, r.anioInicio)),
  )
  const minimo = toPeriodoIndex(mesFin, anioFin) - MAX_PERIODOS_RANGO + 1
  const inicio = fromPeriodoIndex(Math.max(primero, minimo))
  return {
    mesInicio: inicio.mes,
    anioInicio: inicio.anio,
    mesFin,
    anioFin,
    recortado: primero < minimo,
  }
}

export function formatPeriodoCorto(mes, anio) {
  const nombreMes = NOMBRES_MESES_CORTOS[Number(mes) - 1] || String(mes)
  return `${nombreMes} ${anio}`
}

export function formatPeriodoLargo(mes, anio) {
  const nombreMes = NOMBRES_MESES[Number(mes) - 1] || String(mes)
  return `${nombreMes} ${anio}`
}

export function formatInicioFacturacionPredio(
  predio,
  { corto = false, incluirIso = false } = {},
) {
  const inicio = obtenerInicioFacturacionPredio(predio)
  if (!inicio) return 'No registrado'

  const periodoTexto = corto
    ? formatPeriodoCorto(inicio.mes, inicio.anio)
    : formatPeriodoLargo(inicio.mes, inicio.anio)

  if (inicio.origen === 'fechaCreacion') {
    return corto
      ? `${periodoTexto} (creación)`
      : `${periodoTexto} (según fecha de creación)`
  }

  if (incluirIso) {
    return `${periodoTexto} (${inicio.fechaIso})`
  }

  return periodoTexto
}

export function validarRangoPeriodos(mesInicio, anioInicio, mesFin, anioFin) {
  const mIni = Number(mesInicio)
  const aIni = Number(anioInicio)
  const mFin = Number(mesFin)
  const aFin = Number(anioFin)

  if (
    !Number.isInteger(mIni) ||
    !Number.isInteger(mFin) ||
    !Number.isInteger(aIni) ||
    !Number.isInteger(aFin)
  ) {
    return { valido: false, error: 'Selecciona meses y años válidos.' }
  }

  if (mIni < 1 || mIni > 12 || mFin < 1 || mFin > 12) {
    return { valido: false, error: 'El mes debe estar entre 1 y 12.' }
  }

  if (aIni < 2000 || aFin < 2000 || aIni > 2100 || aFin > 2100) {
    return { valido: false, error: 'El año debe estar entre 2000 y 2100.' }
  }

  const idxInicio = toPeriodoIndex(mIni, aIni)
  const idxFin = toPeriodoIndex(mFin, aFin)

  if (idxInicio > idxFin) {
    return {
      valido: false,
      error: 'El periodo inicial no puede ser posterior al periodo final.',
    }
  }

  const cantidadMeses = idxFin - idxInicio + 1
  if (cantidadMeses > MAX_PERIODOS_RANGO) {
    return {
      valido: false,
      error: `El rango máximo permitido por lote es de ${MAX_PERIODOS_RANGO} meses (10 años).`,
    }
  }

  return { valido: true, error: '', cantidadMeses }
}

export function generarListaPeriodos(mesInicio, anioInicio, mesFin, anioFin) {
  const validacion = validarRangoPeriodos(mesInicio, anioInicio, mesFin, anioFin)
  if (!validacion.valido) {
    return []
  }

  const idxInicio = toPeriodoIndex(mesInicio, anioInicio)
  const idxFin = toPeriodoIndex(mesFin, anioFin)
  const periodos = []

  for (let idx = idxInicio; idx <= idxFin; idx += 1) {
    const { mes, anio } = fromPeriodoIndex(idx)
    periodos.push({
      mes,
      anio,
      key: clavePeriodo(mes, anio),
    })
  }

  return periodos
}

export function obtenerAtajosRango(fechaReferencia = new Date()) {
  const mesActual = fechaReferencia.getMonth() + 1
  const anioActual = fechaReferencia.getFullYear()
  const idxActual = toPeriodoIndex(mesActual, anioActual)
  const hace6 = fromPeriodoIndex(idxActual - 5)
  const hace12 = fromPeriodoIndex(idxActual - 11)

  return [
    {
      id: 'anio-actual',
      label: `Desde ene ${anioActual}`,
      mesInicio: 1,
      anioInicio: anioActual,
      mesFin: mesActual,
      anioFin: anioActual,
    },
    {
      id: 'ultimos-6',
      label: 'Últimos 6 meses',
      mesInicio: hace6.mes,
      anioInicio: hace6.anio,
      mesFin: mesActual,
      anioFin: anioActual,
    },
    {
      id: 'ultimos-12',
      label: 'Últimos 12 meses',
      mesInicio: hace12.mes,
      anioInicio: hace12.anio,
      mesFin: mesActual,
      anioFin: anioActual,
    },
  ]
}

export function buscarTarifaParaPeriodo(tarifas, tipoPredioId, mes, anio) {
  if (!Array.isArray(tarifas) || tipoPredioId == null || tipoPredioId === '') {
    return null
  }

  const tipoIdNum = Number(tipoPredioId)
  const inicioMes = primerDiaDelMesIso(mes, anio)
  const finMes = ultimoDiaDelMesIso(mes, anio)

  const candidatas = tarifas.filter((tarifa) => {
    const tarifaTipoId = Number(tarifa?.tipoPredio?.id ?? tarifa?.tipoPredioId)
    if (tarifaTipoId !== tipoIdNum) return false

    const fechaInicio = normalizarFechaIso(tarifa?.fechaInicio)
    const fechaFin = normalizarFechaIso(tarifa?.fechaFin)

    if (!fechaInicio) return false
    if (fechaInicio > finMes) return false
    if (fechaFin && fechaFin < inicioMes) return false
    return true
  })

  if (candidatas.length === 0) return null

  candidatas.sort((a, b) => {
    const fechaA = normalizarFechaIso(a?.fechaInicio)
    const fechaB = normalizarFechaIso(b?.fechaInicio)
    if (fechaA !== fechaB) {
      return fechaB.localeCompare(fechaA)
    }
    return Number(b?.id ?? 0) - Number(a?.id ?? 0)
  })

  return candidatas[0]
}

export function filtrarPrediosPorAlcance({
  predios = [],
  scopeType = 'predio',
  predioId = '',
  propietarioId = '',
}) {
  if (!Array.isArray(predios)) return []

  if (scopeType === 'todos') return predios

  if (scopeType === 'suscriptor') {
    if (!propietarioId) return []
    return predios.filter(
      (p) => String(p?.propietario?.id ?? '') === String(propietarioId),
    )
  }

  if (!predioId) return []
  return predios.filter((p) => String(p?.id ?? '') === String(predioId))
}

export function construirPlanFacturacionRango({
  prediosSeleccionados = [],
  periodos = [],
  facturasExistentes = [],
  tarifas = [],
}) {
  const facturasPorCodigo = new Map()
  const facturasPorPredioId = new Map()

  if (Array.isArray(facturasExistentes)) {
    for (const factura of facturasExistentes) {
      const pKey = clavePeriodo(factura?.mes, factura?.anio)
      const codigoNorm = normalizarCodigoPredio(factura?.codigoPredio)
      if (codigoNorm) {
        facturasPorCodigo.set(`${codigoNorm}__${pKey}`, factura)
      }
      const fPredioId = factura?.predioId ?? factura?.predio?.id
      if (fPredioId != null && fPredioId !== '') {
        facturasPorPredioId.set(`${fPredioId}__${pKey}`, factura)
      }
    }
  }

  const items = []
  let yaFacturados = 0
  let anterioresAlInicio = 0
  let pendientes = 0
  let sinTarifa = 0
  let valorEstimadoTotal = 0

  for (const predio of prediosSeleccionados) {
    if (!predio) continue
    const codigoNorm = normalizarCodigoPredio(predio.codigoPredio)
    const tipoPredioId = predio.tipoPredio?.id ?? predio.tipoPredioId ?? null
    const inicioFacturacion = obtenerInicioFacturacionPredio(predio)

    for (const periodo of periodos) {
      const pKey = clavePeriodo(periodo.mes, periodo.anio)
      const existente =
        facturasPorPredioId.get(`${predio.id}__${pKey}`) ||
        (codigoNorm ? facturasPorCodigo.get(`${codigoNorm}__${pKey}`) : null) ||
        null

      const yaFacturado = Boolean(existente)
      const antesDeInicio =
        !yaFacturado &&
        esPeriodoAnteriorAlInicioFacturacion(inicioFacturacion, periodo.mes, periodo.anio)
      const tarifa = buscarTarifaParaPeriodo(
        tarifas,
        tipoPredioId,
        periodo.mes,
        periodo.anio,
      )
      const tieneTarifa = Boolean(tarifa && Number(tarifa.valor) > 0)
      const tarifaValor = tieneTarifa ? Number(tarifa.valor) : null

      if (yaFacturado) {
        yaFacturados += 1
      } else if (antesDeInicio) {
        anterioresAlInicio += 1
      } else {
        pendientes += 1
        if (tieneTarifa) {
          valorEstimadoTotal += tarifaValor
        } else {
          sinTarifa += 1
        }
      }

      items.push({
        key: `${predio.id}__${pKey}`,
        predioId: Number(predio.id),
        codigoPredio: predio.codigoPredio || '',
        nombrePredio: predio.nombrePredio || '',
        propietarioNombre: predio.propietario?.nombreCompleto || '',
        tipoPredioId,
        tipoPredioNombre: predio.tipoPredio?.nombre || '',
        mes: periodo.mes,
        anio: periodo.anio,
        yaFacturado,
        antesDeInicio,
        inicioFacturacion: inicioFacturacion
          ? {
              mes: inicioFacturacion.mes,
              anio: inicioFacturacion.anio,
              fechaIso: inicioFacturacion.fechaIso,
              origen: inicioFacturacion.origen,
            }
          : null,
        estadoExistente: existente?.estado || null,
        valorExistente:
          existente?.valorFactura != null ? Number(existente.valorFactura) : null,
        tieneTarifa,
        tarifaValor,
      })
    }
  }

  return {
    items,
    resumen: {
      totalSlots: items.length,
      yaFacturados,
      anterioresAlInicio,
      pendientes,
      sinTarifa,
      valorEstimadoTotal,
    },
  }
}

/** Predios del plan con al menos un mes facturable y sin factura. */
export function agruparPendientesPorPredio(items = []) {
  const porPredio = new Map()
  for (const item of items) {
    if (item.yaFacturado || item.antesDeInicio) continue
    const actual = porPredio.get(item.predioId)
    if (actual) {
      actual.meses += 1
    } else {
      porPredio.set(item.predioId, {
        predioId: item.predioId,
        codigoPredio: item.codigoPredio,
        propietarioNombre: item.propietarioNombre,
        primerMes: item.mes,
        primerAnio: item.anio,
        meses: 1,
      })
    }
  }
  return [...porPredio.values()]
}

export function resumirResultadosLote(resultados = {}, totalOmitidas = 0) {
  let creadas = 0
  let fallidas = 0
  const errores = []

  for (const [key, res] of Object.entries(resultados || {})) {
    if (res?.status === 'ok') {
      creadas += 1
    } else if (res?.status === 'error') {
      fallidas += 1
      errores.push({
        key,
        message: res.message || 'Error desconocido al generar la factura.',
      })
    }
  }

  return {
    creadas,
    fallidas,
    omitidas: totalOmitidas,
    errores,
  }
}

/** Acepta también la lista simple que devolvían las versiones anteriores del backend. */
export function normalizarGeneracionMensual(data) {
  if (Array.isArray(data)) return { generadas: data, omitidos: [] }
  return {
    generadas: Array.isArray(data?.generadas) ? data.generadas : [],
    omitidos: Array.isArray(data?.omitidos) ? data.omitidos : [],
  }
}
