import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MAX_PERIODOS_RANGO,
  buscarTarifaParaPeriodo,
  construirPlanFacturacionRango,
  esPeriodoAnteriorAlInicioFacturacion,
  extraerPeriodoDesdeFechaIso,
  agruparPendientesPorPredio,
  filtrarPrediosPorAlcance,
  formatInicioFacturacionPredio,
  generarListaPeriodos,
  normalizarGeneracionMensual,
  obtenerAtajosRango,
  obtenerInicioFacturacionPredio,
  obtenerRangoDesdeInicio,
  obtenerRangoDesdePrimerInicio,
  resumirResultadosLote,
  validarRangoPeriodos,
} from './facturacionMasivaUtils.js'

test('genera periodos ordenados cruzando cambio de año', () => {
  const periodos = generarListaPeriodos(11, 2024, 2, 2025)

  assert.deepEqual(periodos, [
    { mes: 11, anio: 2024, key: '2024-11' },
    { mes: 12, anio: 2024, key: '2024-12' },
    { mes: 1, anio: 2025, key: '2025-01' },
    { mes: 2, anio: 2025, key: '2025-02' },
  ])
})

test('rechaza rangos invertidos o superiores al límite máximo', () => {
  assert.equal(validarRangoPeriodos(5, 2025, 3, 2025).valido, false)
  assert.deepEqual(generarListaPeriodos(5, 2025, 3, 2025), [])

  const demasiadoLargo = validarRangoPeriodos(1, 2015, 1, 2026)
  assert.equal(demasiadoLargo.valido, false)
  assert.match(demasiadoLargo.error, new RegExp(String(MAX_PERIODOS_RANGO)))
})

test('calcula atajos de rango correctamente respecto a la fecha de referencia', () => {
  const atajos = obtenerAtajosRango(new Date(2026, 11, 20))
  const anioActual = atajos.find((a) => a.id === 'anio-actual')
  const ultimos6 = atajos.find((a) => a.id === 'ultimos-6')
  const ultimos12 = atajos.find((a) => a.id === 'ultimos-12')

  assert.equal(atajos.length, 3)
  assert.deepEqual(
    {
      mi: anioActual.mesInicio,
      ai: anioActual.anioInicio,
      mf: anioActual.mesFin,
      af: anioActual.anioFin,
    },
    { mi: 1, ai: 2026, mf: 12, af: 2026 },
  )
  assert.deepEqual(
    {
      mi: ultimos6.mesInicio,
      ai: ultimos6.anioInicio,
      mf: ultimos6.mesFin,
      af: ultimos6.anioFin,
    },
    { mi: 7, ai: 2026, mf: 12, af: 2026 },
  )
  assert.deepEqual(
    {
      mi: ultimos12.mesInicio,
      ai: ultimos12.anioInicio,
      mf: ultimos12.mesFin,
      af: ultimos12.anioFin,
    },
    { mi: 1, ai: 2026, mf: 12, af: 2026 },
  )
})

test('selecciona la tarifa vigente correcta según tipo de predio y fecha', () => {
  const tarifas = [
    { id: 1, tipoPredio: { id: 10 }, valor: 15000, fechaInicio: '2024-01-01', fechaFin: '2024-12-31' },
    { id: 2, tipoPredio: { id: 10 }, valor: 18000, fechaInicio: '2025-01-01', fechaFin: null },
    { id: 3, tipoPredio: { id: 20 }, valor: 35000, fechaInicio: '2025-01-01', fechaFin: null },
  ]

  assert.equal(buscarTarifaParaPeriodo(tarifas, 10, 6, 2024)?.valor, 15000)
  assert.equal(buscarTarifaParaPeriodo(tarifas, 10, 1, 2025)?.valor, 18000)
  assert.equal(buscarTarifaParaPeriodo(tarifas, 20, 12, 2025)?.valor, 35000)
  assert.equal(buscarTarifaParaPeriodo(tarifas, 10, 12, 2023), null)
})

test('construye el plan omitiendo facturas existentes y detectando periodos sin tarifa', () => {
  const prediosSeleccionados = [
    {
      id: 1,
      codigoPredio: 'PR-001',
      nombrePredio: 'La Esperanza',
      propietario: { id: 50, nombreCompleto: 'Ana Gómez' },
      tipoPredio: { id: 10, nombre: 'Residencial' },
    },
  ]
  const periodos = generarListaPeriodos(12, 2024, 3, 2025)
  const facturasExistentes = [
    { id: 99, codigoPredio: 'pr-001', mes: 1, anio: 2025, estado: 'PAGADA', valorFactura: 18000 },
  ]
  const tarifas = [
    { id: 2, tipoPredio: { id: 10 }, valor: 18000, fechaInicio: '2025-01-01', fechaFin: null },
  ]

  const plan = construirPlanFacturacionRango({
    prediosSeleccionados,
    periodos,
    facturasExistentes,
    tarifas,
  })

  assert.equal(plan.resumen.totalSlots, 4)
  assert.equal(plan.resumen.yaFacturados, 1)
  assert.equal(plan.resumen.pendientes, 3)
  assert.equal(plan.resumen.sinTarifa, 1)
  assert.equal(plan.resumen.valorEstimadoTotal, 36000)

  const ene = plan.items.find((i) => i.mes === 1 && i.anio === 2025)
  assert.equal(ene.yaFacturado, true)
  assert.equal(ene.estadoExistente, 'PAGADA')

  const dic = plan.items.find((i) => i.mes === 12 && i.anio === 2024)
  assert.equal(dic.yaFacturado, false)
  assert.equal(dic.tieneTarifa, false)
})

test('filtra predios por alcance individual o por suscriptor y resume resultados', () => {
  const predios = [
    { id: 1, propietario: { id: 10 } },
    { id: 2, propietario: { id: 10 } },
    { id: 3, propietario: { id: 20 } },
  ]

  assert.equal(
    filtrarPrediosPorAlcance({ predios, scopeType: 'predio', predioId: '2' }).length,
    1,
  )
  assert.equal(
    filtrarPrediosPorAlcance({ predios, scopeType: 'suscriptor', propietarioId: '10' }).length,
    2,
  )

  const resumen = resumirResultadosLote(
    {
      '1__2025-01': { status: 'ok' },
      '1__2025-02': { status: 'ok' },
      '1__2025-03': { status: 'error', message: 'Sin tarifa vigente' },
    },
    4,
  )
  assert.equal(resumen.creadas, 2)
  assert.equal(resumen.fallidas, 1)
  assert.equal(resumen.omitidas, 4)
  assert.equal(resumen.errores[0].message, 'Sin tarifa vigente')
})

test('resuelve fechaInicioFacturacion y respaldo fechaCreacion sin desfase de zona horaria', () => {
  assert.deepEqual(extraerPeriodoDesdeFechaIso('2026-01-01'), {
    anio: 2026,
    mes: 1,
    fechaIso: '2026-01-01',
  })
  assert.deepEqual(extraerPeriodoDesdeFechaIso('2026-10-18T09:30:00'), {
    anio: 2026,
    mes: 10,
    fechaIso: '2026-10-18',
  })
  assert.equal(extraerPeriodoDesdeFechaIso(''), null)

  const predioConFecha = {
    fechaInicioFacturacion: '2026-08-01',
    fechaCreacion: '2026-01-15T10:00:00',
  }
  const inicioExplicito = obtenerInicioFacturacionPredio(predioConFecha)
  assert.equal(inicioExplicito.mes, 8)
  assert.equal(inicioExplicito.anio, 2026)
  assert.equal(inicioExplicito.origen, 'fechaInicioFacturacion')
  assert.equal(
    formatInicioFacturacionPredio(predioConFecha, { incluirIso: true }),
    'Agosto 2026 (2026-08-01)',
  )

  const predioLegacy = {
    fechaInicioFacturacion: null,
    fechaCreacion: '2026-10-18T09:30:00',
  }
  const inicioLegacy = obtenerInicioFacturacionPredio(predioLegacy)
  assert.equal(inicioLegacy.mes, 10)
  assert.equal(inicioLegacy.anio, 2026)
  assert.equal(inicioLegacy.origen, 'fechaCreacion')
  assert.equal(
    formatInicioFacturacionPredio(predioLegacy, { corto: true }),
    'Oct 2026 (creación)',
  )

  assert.equal(esPeriodoAnteriorAlInicioFacturacion(inicioExplicito, 7, 2026), true)
  assert.equal(esPeriodoAnteriorAlInicioFacturacion(inicioExplicito, 8, 2026), false)
})

test('omite periodos anteriores a fechaInicioFacturacion en el plan de facturacion masiva', () => {
  const prediosSeleccionados = [
    {
      id: 1,
      codigoPredio: 'AP-0001',
      nombrePredio: 'La Esperanza',
      tipoPredio: { id: 10, nombre: 'Residencial' },
      fechaInicioFacturacion: '2026-10-01',
    },
  ]
  const periodos = generarListaPeriodos(8, 2026, 12, 2026)
  const facturasExistentes = [
    { id: 1, predioId: 1, mes: 10, anio: 2026, estado: 'PAGADA', valorFactura: 15000 },
  ]
  const tarifas = [
    { id: 2, tipoPredio: { id: 10 }, valor: 15000, fechaInicio: '2026-01-01', fechaFin: null },
  ]

  const plan = construirPlanFacturacionRango({
    prediosSeleccionados,
    periodos,
    facturasExistentes,
    tarifas,
  })

  assert.equal(plan.resumen.totalSlots, 5)
  assert.equal(plan.resumen.anterioresAlInicio, 2)
  assert.equal(plan.resumen.yaFacturados, 1)
  assert.equal(plan.resumen.pendientes, 2)
  assert.equal(plan.resumen.valorEstimadoTotal, 30000)

  const sep = plan.items.find((i) => i.mes === 9 && i.anio === 2026)
  assert.equal(sep.antesDeInicio, true)
  assert.equal(sep.yaFacturado, false)

  const nov = plan.items.find((i) => i.mes === 11 && i.anio === 2026)
  assert.equal(nov.antesDeInicio, false)
  assert.equal(nov.yaFacturado, false)
})

test('lee la generacion mensual con omitidos y el formato anterior', () => {
  const omitidos = [{ predioId: 1, codigoPredio: 'AP-0001', motivo: 'Sin tarifa' }]
  assert.deepEqual(normalizarGeneracionMensual({ generadas: [{ id: 5 }], omitidos }), {
    generadas: [{ id: 5 }],
    omitidos,
  })
  assert.deepEqual(normalizarGeneracionMensual([{ id: 5 }]), {
    generadas: [{ id: 5 }],
    omitidos: [],
  })
  assert.deepEqual(normalizarGeneracionMensual(null), { generadas: [], omitidos: [] })
})

test('propone facturar desde el inicio del predio hasta el mes actual', () => {
  const predio = (fechaInicioFacturacion) => ({ fechaInicioFacturacion })
  assert.deepEqual(obtenerRangoDesdeInicio(predio('2026-09-01'), '2026-12-27'), {
    mesInicio: 9,
    anioInicio: 2026,
    mesFin: 12,
    anioFin: 2026,
  })
  assert.deepEqual(obtenerRangoDesdeInicio(predio('2026-12-01'), '2026-12-01'), {
    mesInicio: 12,
    anioInicio: 2026,
    mesFin: 12,
    anioFin: 2026,
  })
  assert.equal(obtenerRangoDesdeInicio(predio('2027-01-01'), '2026-12-31'), null)
  assert.equal(obtenerRangoDesdeInicio(predio(null), '2026-12-31'), null)
})

test('detecta en todos los predios los meses sin factura del rango', () => {
  const tipoPredio = { id: 1, nombre: 'Residencial' }
  const predio = (id, codigoPredio, propietario, fechaInicioFacturacion) => ({
    id, codigoPredio, tipoPredio, fechaInicioFacturacion,
    propietario: { id: propietario, nombreCompleto: `Dueño ${propietario}` },
  })
  const predios = [
    predio(1, 'A-1', 10, '2026-01-01'),
    predio(2, 'B-1', 20, '2026-11-01'),
    predio(3, 'C-1', 30, '2026-01-01'),
    predio(4, 'D-1', 40, '2027-01-01'),
  ]
  const factura = (codigoPredio, mes) => ({ codigoPredio, mes, anio: 2026, estado: 'PAGADA' })
  const plan = construirPlanFacturacionRango({
    prediosSeleccionados: filtrarPrediosPorAlcance({ predios, scopeType: 'todos' }),
    periodos: generarListaPeriodos(10, 2026, 12, 2026),
    facturasExistentes: [
      factura('A-1', 11),
      factura('C-1', 10), factura('C-1', 11), factura('C-1', 12),
    ],
    tarifas: [{ id: 1, tipoPredio, valor: 8000, fechaInicio: '2026-01-01', fechaFin: null }],
  })

  const pendientes = plan.items.filter((i) => !i.yaFacturado && !i.antesDeInicio)
  assert.deepEqual(pendientes.map((i) => `${i.codigoPredio} ${i.mes}`), [
    'A-1 10', 'A-1 12', 'B-1 11', 'B-1 12',
  ])
  assert.deepEqual(
    agruparPendientesPorPredio(plan.items).map((p) => [p.codigoPredio, p.propietarioNombre, p.meses]),
    [['A-1', 'Dueño 10', 2], ['B-1', 'Dueño 20', 2]],
  )
  assert.equal(plan.resumen.valorEstimadoTotal, 32000)
})

test('revisa cada predio desde su propio inicio sin elegir el rango', () => {
  const tipoPredio = { id: 1 }
  const predios = [
    { id: 1, codigoPredio: 'A-1', tipoPredio, fechaInicioFacturacion: '2026-10-01' },
    { id: 2, codigoPredio: 'B-1', tipoPredio, fechaInicioFacturacion: '2025-12-01' },
    { id: 3, codigoPredio: 'C-1', tipoPredio, fechaInicioFacturacion: '2027-02-01' },
  ]
  const rango = obtenerRangoDesdePrimerInicio(predios, '2026-12-27')
  assert.deepEqual(rango, {
    mesInicio: 12, anioInicio: 2025, mesFin: 12, anioFin: 2026, recortado: false,
  })

  const plan = construirPlanFacturacionRango({
    prediosSeleccionados: predios,
    periodos: generarListaPeriodos(rango.mesInicio, rango.anioInicio, rango.mesFin, rango.anioFin),
    facturasExistentes: [{ codigoPredio: 'A-1', mes: 10, anio: 2026 }],
    tarifas: [],
  })
  assert.deepEqual(
    agruparPendientesPorPredio(plan.items).map((p) => [p.codigoPredio, p.primerMes, p.primerAnio, p.meses]),
    [['A-1', 11, 2026, 2], ['B-1', 12, 2025, 13]],
  )
})

test('limita el rango automatico al maximo por lote y lo indica', () => {
  const rango = obtenerRangoDesdePrimerInicio(
    [{ fechaInicioFacturacion: '2010-01-01' }],
    '2026-12-27',
  )
  assert.equal(rango.recortado, true)
  assert.equal(
    validarRangoPeriodos(rango.mesInicio, rango.anioInicio, rango.mesFin, rango.anioFin).cantidadMeses,
    120,
  )
  assert.equal(obtenerRangoDesdePrimerInicio([], '2026-12-27'), null)
})
