import { useMemo, useRef, useState } from 'react'
import AdminModal from '../AdminModal/AdminModal.jsx'
import { generarFactura } from '../../services/facturaService.js'
import {
  NOMBRES_MESES,
  agruparPendientesPorPredio,
  construirPlanFacturacionRango,
  filtrarPrediosPorAlcance,
  formatInicioFacturacionPredio,
  formatPeriodoCorto,
  generarListaPeriodos,
  obtenerAtajosRango,
  obtenerInicioFacturacionPredio,
  obtenerRangoDesdePrimerInicio,
  resumirResultadosLote,
  validarRangoPeriodos,
} from '../../utils/facturacionMasivaUtils.js'
import { fechaHoyColombia } from '../../utils/fechaUtils.js'
import { formatPeriodo, moneyFormat } from '../../utils/whatsappCobroUtils.js'
import './GenerarFacturasRangoModal.css'

function GenerarFacturasRangoModal({
  predios = [],
  usuarios = [],
  facturas = [],
  tarifas = [],
  predioInicial = null,
  rangoInicial = null,
  onClose,
  onSuccess,
}) {
  const hoy = useMemo(() => new Date(), [])
  const mesActual = hoy.getMonth() + 1
  const anioActual = hoy.getFullYear()
  const atajos = useMemo(() => obtenerAtajosRango(hoy), [hoy])

  const rangoAutomatico = useMemo(
    () => obtenerRangoDesdePrimerInicio(predios, fechaHoyColombia()),
    [predios],
  )
  const rangoDefecto = rangoInicial ?? rangoAutomatico

  const [scopeType, setScopeType] = useState('todos')
  const [predioId, setPredioId] = useState('')
  const [propietarioId, setPropietarioId] = useState('')
  const [busquedaPredio, setBusquedaPredio] = useState('')
  const [busquedaSuscriptor, setBusquedaSuscriptor] = useState('')

  const [mesInicio, setMesInicio] = useState(rangoDefecto?.mesInicio ?? 1)
  const [anioInicio, setAnioInicio] = useState(
    rangoDefecto?.anioInicio ?? anioActual,
  )
  const [mesFin, setMesFin] = useState(rangoDefecto?.mesFin ?? mesActual)
  const [anioFin, setAnioFin] = useState(rangoDefecto?.anioFin ?? anioActual)

  const [deseleccionados, setDeseleccionados] = useState(() => new Set())
  const [ocultarFacturados, setOcultarFacturados] = useState(!predioInicial)

  const [busy, setBusy] = useState(false)
  const [progreso, setProgreso] = useState(null)
  const [resultados, setResultados] = useState({})
  const [planSnapshot, setPlanSnapshot] = useState(null)
  const [loteResumen, setLoteResumen] = useState(null)
  const [detenido, setDetenido] = useState(false)
  const cancelRef = useRef(false)

  const conteoPrediosPorUsuario = useMemo(() => {
    const mapa = {}
    predios.forEach((p) => {
      const uid = p?.propietario?.id
      if (uid != null) {
        mapa[uid] = (mapa[uid] || 0) + 1
      }
    })
    return mapa
  }, [predios])

  const prediosFiltrados = useMemo(() => {
    const q = busquedaPredio.trim().toLowerCase()
    if (!q) return predios
    return predios.filter((p) => {
      if (String(p.id) === String(predioId)) return true
      const texto = `${p.codigoPredio || ''} ${p.nombrePredio || ''} ${p.propietario?.nombreCompleto || ''} ${p.propietario?.cedula || ''}`
        .toLowerCase()
      return texto.includes(q)
    })
  }, [predios, busquedaPredio, predioId])

  const usuariosFiltrados = useMemo(() => {
    const q = busquedaSuscriptor.trim().toLowerCase()
    const ordenados = [...usuarios].sort((a, b) => {
      const countDiff = (conteoPrediosPorUsuario[b.id] || 0) - (conteoPrediosPorUsuario[a.id] || 0)
      if (countDiff !== 0) return countDiff
      return String(a.nombreCompleto || '').localeCompare(String(b.nombreCompleto || ''))
    })
    if (!q) return ordenados
    return ordenados.filter((u) => {
      if (String(u.id) === String(propietarioId)) return true
      const texto = `${u.cedula || ''} ${u.nombreCompleto || ''}`.toLowerCase()
      return texto.includes(q)
    })
  }, [usuarios, busquedaSuscriptor, propietarioId, conteoPrediosPorUsuario])

  const prediosSeleccionados = useMemo(
    () =>
      predioInicial
        ? [predioInicial]
        : filtrarPrediosPorAlcance({
            predios,
            scopeType,
            predioId,
            propietarioId,
          }),
    [predioInicial, predios, scopeType, predioId, propietarioId],
  )

  const validacionRango = useMemo(
    () => validarRangoPeriodos(mesInicio, anioInicio, mesFin, anioFin),
    [mesInicio, anioInicio, mesFin, anioFin],
  )

  const periodos = useMemo(
    () => generarListaPeriodos(mesInicio, anioInicio, mesFin, anioFin),
    [mesInicio, anioInicio, mesFin, anioFin],
  )

  const planVivo = useMemo(
    () =>
      construirPlanFacturacionRango({
        prediosSeleccionados,
        periodos,
        facturasExistentes: facturas,
        tarifas,
      }),
    [prediosSeleccionados, periodos, facturas, tarifas],
  )

  const mostrandoResultados = Boolean(planSnapshot)
  const planActivo = planSnapshot || planVivo
  // Aquí no se recibe la lista de facturas: cambiar el rango tras generar
  // volvería a ofrecer las recién creadas.
  const rangoBloqueado = busy || (Boolean(predioInicial) && mostrandoResultados)

  const prediosPendientes = useMemo(
    () => agruparPendientesPorPredio(planActivo.items),
    [planActivo.items],
  )
  const prediosSinPendientes =
    prediosSeleccionados.length - prediosPendientes.length

  const itemsSeleccionados = useMemo(
    () =>
      planActivo.items.filter(
        (item) =>
          !item.yaFacturado &&
          !item.antesDeInicio &&
          !deseleccionados.has(item.key),
      ),
    [planActivo.items, deseleccionados],
  )

  const resumenSeleccion = useMemo(() => {
    let sinTarifa = 0
    let valorEstimado = 0
    itemsSeleccionados.forEach((item) => {
      if (item.tieneTarifa) {
        valorEstimado += item.tarifaValor
      } else {
        sinTarifa += 1
      }
    })
    return {
      cantidad: itemsSeleccionados.length,
      sinTarifa,
      valorEstimado,
    }
  }, [itemsSeleccionados])

  const filasVisibles = useMemo(() => {
    if (!ocultarFacturados) return planActivo.items
    return planActivo.items.filter(
      (item) => !item.yaFacturado && !item.antesDeInicio,
    )
  }, [planActivo.items, ocultarFacturados])

  const itemsFallidos = useMemo(() => {
    if (!mostrandoResultados) return []
    return planActivo.items.filter((item) => resultados[item.key]?.status === 'error')
  }, [mostrandoResultados, planActivo.items, resultados])

  function limpiarResultados() {
    setPlanSnapshot(null)
    setResultados({})
    setLoteResumen(null)
    setProgreso(null)
    setDetenido(false)
  }

  function cambiarAlcance(alcance) {
    limpiarResultados()
    setScopeType(alcance)
    setDeseleccionados(new Set())
    setOcultarFacturados(alcance === 'todos')
  }

  function aplicarAtajo(atajo) {
    limpiarResultados()
    setMesInicio(atajo.mesInicio)
    setAnioInicio(atajo.anioInicio)
    setMesFin(atajo.mesFin)
    setAnioFin(atajo.anioFin)
    setDeseleccionados(new Set())
  }

  function toggleItem(key) {
    if (busy || mostrandoResultados) return
    setDeseleccionados((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  function seleccionarTodosPendientes() {
    if (busy || mostrandoResultados) return
    setDeseleccionados(new Set())
  }

  function deseleccionarTodosPendientes() {
    if (busy || mostrandoResultados) return
    const todos = new Set()
    planActivo.items.forEach((item) => {
      if (!item.yaFacturado && !item.antesDeInicio) todos.add(item.key)
    })
    setDeseleccionados(todos)
  }

  async function ejecutarLote(cola, snapshotBase, resultadosIniciales = {}) {
    if (cola.length === 0) return

    cancelRef.current = false
    setBusy(true)
    setDetenido(false)
    setLoteResumen(null)
    setPlanSnapshot(snapshotBase)

    const acumulado = { ...resultadosIniciales }
    setResultados({ ...acumulado })

    let fueDetenido = false
    const facturasCreadas = []

    for (let i = 0; i < cola.length; i += 1) {
      if (cancelRef.current) {
        fueDetenido = true
        break
      }

      const item = cola[i]
      const etiqueta = `${item.codigoPredio} · ${formatPeriodo(item.mes, item.anio)}`
      setProgreso({ actual: i + 1, total: cola.length, etiqueta })
      acumulado[item.key] = { status: 'running' }
      setResultados({ ...acumulado })

      try {
        const creada = await generarFactura({
          predioId: item.predioId,
          mes: item.mes,
          anio: item.anio,
        })
        facturasCreadas.push(creada)
        acumulado[item.key] = { status: 'ok', factura: creada }
      } catch (err) {
        acumulado[item.key] = {
          status: 'error',
          message: err.message || 'No fue posible generar la factura.',
        }
      }

      setResultados({ ...acumulado })
    }

    const omitidas = snapshotBase.items.filter(
      (item) =>
        item.yaFacturado ||
        item.antesDeInicio ||
        deseleccionados.has(item.key),
    ).length
    const resumenFinal = resumirResultadosLote(acumulado, omitidas)

    setDetenido(fueDetenido)
    setLoteResumen(resumenFinal)
    setBusy(false)
    setProgreso(null)

    if (onSuccess && facturasCreadas.length > 0) {
      await onSuccess({
        creadas: facturasCreadas.length,
        fallidas: resumenFinal.fallidas,
        omitidas: resumenFinal.omitidas,
        detenido: fueDetenido,
      })
    }
  }

  function handleGenerar() {
    if (busy || !validacionRango.valido || itemsSeleccionados.length === 0) return
    ejecutarLote(itemsSeleccionados, planVivo, {})
  }

  function handleReintentarFallidas() {
    if (busy || !planSnapshot || itemsFallidos.length === 0) return
    ejecutarLote(itemsFallidos, planSnapshot, resultados)
  }

  function handleDetener() {
    cancelRef.current = true
  }

  function handleNuevaGeneracion() {
    limpiarResultados()
    setDeseleccionados(new Set())
  }

  const porcentajeProgreso = progreso
    ? Math.round((progreso.actual / Math.max(progreso.total, 1)) * 100)
    : 0

  function renderEstadoCelda(item) {
    const res = resultados[item.key]
    if (res?.status === 'running') {
      return <span className="rango-modal__badge rango-modal__badge--running">Generando...</span>
    }
    if (res?.status === 'ok') {
      return <span className="rango-modal__badge rango-modal__badge--ok">Creada</span>
    }
    if (res?.status === 'error') {
      return (
        <div>
          <span className="rango-modal__badge rango-modal__badge--error">Error</span>
          <div className="rango-modal__error-note">{res.message}</div>
        </div>
      )
    }
    if (item.yaFacturado) {
      return (
        <span className="rango-modal__badge rango-modal__badge--skip">
          Ya facturado{item.estadoExistente ? ` (${item.estadoExistente})` : ''}
        </span>
      )
    }
    if (item.antesDeInicio) {
      const inicioTexto = item.inicioFacturacion
        ? formatPeriodoCorto(
            item.inicioFacturacion.mes,
            item.inicioFacturacion.anio,
          )
        : 'inicio'
      return (
        <span className="rango-modal__badge rango-modal__badge--skip">
          {`Antes de inicio (${inicioTexto})`}
        </span>
      )
    }
    if (!item.tieneTarifa) {
      return (
        <span className="rango-modal__badge rango-modal__badge--warning">
          Sin tarifa
        </span>
      )
    }
    return <span className="rango-modal__badge rango-modal__badge--pending">Por generar</span>
  }

  return (
    <AdminModal
      wide
      eyebrow={
        predioInicial
          ? 'Predio nuevo · Facturación inicial'
          : 'Facturación masiva · Histórico y puesta al día'
      }
      title={
        predioInicial
          ? `Facturar ${predioInicial.codigoPredio} desde su inicio`
          : 'Generar facturas por rango de meses'
      }
      onClose={() => !busy && onClose()}
      actions={
        busy ? (
          <button
            className="admin-button admin-button--danger"
            type="button"
            onClick={handleDetener}
          >
            Detener después de la actual
          </button>
        ) : mostrandoResultados ? (
          <>
            {!predioInicial && (
              <button
                className="admin-button admin-button--secondary"
                type="button"
                onClick={handleNuevaGeneracion}
              >
                Nueva generación
              </button>
            )}
            {itemsFallidos.length > 0 && (
              <button
                className="admin-button admin-button--secondary"
                type="button"
                onClick={handleReintentarFallidas}
              >
                {`Reintentar fallidas (${itemsFallidos.length})`}
              </button>
            )}
            <button
              className="admin-button admin-button--primary"
              type="button"
              onClick={onClose}
            >
              Cerrar
            </button>
          </>
        ) : (
          <>
            <button
              className="admin-button admin-button--secondary"
              type="button"
              onClick={onClose}
            >
              {predioInicial ? 'Ahora no' : 'Cancelar'}
            </button>
            <button
              className="admin-button admin-button--primary"
              type="button"
              disabled={!validacionRango.valido || resumenSeleccion.cantidad === 0}
              onClick={handleGenerar}
            >
              {`Generar ${resumenSeleccion.cantidad} ${
                resumenSeleccion.cantidad === 1 ? 'factura' : 'facturas'
              }`}
            </button>
          </>
        )
      }
    >
      <div className="rango-modal__stack">
        {predioInicial ? (
          <p style={{ margin: 0 }}>
            El predio ya quedó guardado. Revisa los meses pendientes desde su
            inicio de facturación y confirma si quieres generar sus facturas
            ahora. Los meses cuyo plazo de pago ya pasó se crearán como vencidos.
          </p>
        ) : (
          <div className="rango-modal__scope-tabs" role="tablist" aria-label="Alcance de generación">
            <button
              type="button"
              role="tab"
              aria-selected={scopeType === 'todos'}
              disabled={busy}
              className={`rango-modal__scope-tab${
                scopeType === 'todos' ? ' rango-modal__scope-tab--active' : ''
              }`}
              onClick={() => cambiarAlcance('todos')}
            >
              <strong>Todos los predios</strong>
              <span>Detecta los predios de todos los suscriptores con meses sin facturar.</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={scopeType === 'predio'}
              disabled={busy}
              className={`rango-modal__scope-tab${
                scopeType === 'predio' ? ' rango-modal__scope-tab--active' : ''
              }`}
              onClick={() => cambiarAlcance('predio')}
            >
              <strong>Un predio específico</strong>
              <span>Ideal para poner al día una sola matrícula o finca.</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={scopeType === 'suscriptor'}
              disabled={busy}
              className={`rango-modal__scope-tab${
                scopeType === 'suscriptor' ? ' rango-modal__scope-tab--active' : ''
              }`}
              onClick={() => cambiarAlcance('suscriptor')}
            >
              <strong>Todos los predios de un suscriptor</strong>
              <span>Genera en un solo lote todos los predios a nombre de una cédula.</span>
            </button>
          </div>
        )}

        <div className="rango-modal__box">
          <p className="rango-modal__box-title">
            {predioInicial
              ? '1. Predio'
              : scopeType === 'todos'
                ? '1. Predios con meses sin facturar'
                : '1. Selecciona el alcance'}
          </p>
          {scopeType === 'todos' && !predioInicial && validacionRango.valido && (
            <>
              <p style={{ margin: 0 }} role="status">
                {prediosPendientes.length === 0
                  ? 'Ningún predio tiene meses sin facturar en este rango.'
                  : `${prediosPendientes.length} de ${prediosSeleccionados.length} predios tienen meses sin facturar en este rango.`}
                {prediosPendientes.length > 0 && prediosSinPendientes > 0
                  ? ` Sin nada pendiente (se omiten): ${prediosSinPendientes}.`
                  : ''}
              </p>
              <div className="rango-modal__chips">
                {prediosPendientes.map((p) => (
                  <span key={p.predioId} className="rango-modal__chip">
                    <strong>{p.codigoPredio}</strong>
                    {p.propietarioNombre ? ` · ${p.propietarioNombre}` : ''}
                    {` · ${p.meses} ${p.meses === 1 ? 'mes' : 'meses'} sin factura, desde ${formatPeriodoCorto(p.primerMes, p.primerAnio)}`}
                  </span>
                ))}
              </div>
            </>
          )}
          {predioInicial || scopeType === 'todos' ? null : scopeType === 'predio' ? (
            <div className="admin-form">
              <div className="admin-form__grid">
                <label className="admin-form__field">
                  Buscar predio o propietario
                  <input
                    type="search"
                    disabled={busy}
                    placeholder="Código, nombre, cédula o propietario..."
                    value={busquedaPredio}
                    onChange={(e) => setBusquedaPredio(e.target.value)}
                  />
                </label>
                <label className="admin-form__field">
                  Predio ({prediosFiltrados.length})
                  <select
                    disabled={busy}
                    value={predioId}
                    onChange={(e) => {
                      limpiarResultados()
                      setPredioId(e.target.value)
                      setDeseleccionados(new Set())
                    }}
                  >
                    <option value="">Selecciona un predio...</option>
                    {prediosFiltrados.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.codigoPredio} · {p.nombrePredio} (
                        {p.propietario?.nombreCompleto || 'Sin propietario'})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          ) : (
            <div className="admin-form">
              <div className="admin-form__grid">
                <label className="admin-form__field">
                  Buscar suscriptor
                  <input
                    type="search"
                    disabled={busy}
                    placeholder="Cédula o nombre completo..."
                    value={busquedaSuscriptor}
                    onChange={(e) => setBusquedaSuscriptor(e.target.value)}
                  />
                </label>
                <label className="admin-form__field">
                  Suscriptor ({usuariosFiltrados.length})
                  <select
                    disabled={busy}
                    value={propietarioId}
                    onChange={(e) => {
                      limpiarResultados()
                      setPropietarioId(e.target.value)
                      setDeseleccionados(new Set())
                    }}
                  >
                    <option value="">Selecciona un suscriptor...</option>
                    {usuariosFiltrados.map((u) => {
                      const cant = conteoPrediosPorUsuario[u.id] || 0
                      return (
                        <option key={u.id} value={u.id}>
                          {u.cedula} · {u.nombreCompleto} ({cant}{' '}
                          {cant === 1 ? 'predio' : 'predios'})
                        </option>
                      )
                    })}
                  </select>
                </label>
              </div>
            </div>
          )}

          {(predioInicial || scopeType !== 'todos') && prediosSeleccionados.length > 0 && (
            <div className="rango-modal__chips">
              {prediosSeleccionados.map((p) => {
                const inicio = obtenerInicioFacturacionPredio(p)
                return (
                  <span key={p.id} className="rango-modal__chip">
                    <strong>{p.codigoPredio}</strong> · {p.nombrePredio}
                    {p.tipoPredio?.nombre ? ` (${p.tipoPredio.nombre})` : ''}
                    {inicio
                      ? ` · Factura desde ${formatInicioFacturacionPredio(p, { corto: true })}`
                      : ''}
                  </span>
                )
              })}
            </div>
          )}
        </div>

        <div className="rango-modal__box">
          <p className="rango-modal__box-title">2. Define el rango de meses</p>
          <div className="admin-form">
            <div className="rango-modal__period-grid">
              <label className="admin-form__field">
                Mes inicial
                <select
                  disabled={rangoBloqueado}
                  value={mesInicio}
                  onChange={(e) => {
                    limpiarResultados()
                    setMesInicio(Number(e.target.value))
                    setDeseleccionados(new Set())
                  }}
                >
                  {NOMBRES_MESES.map((nombre, index) => (
                    <option key={nombre} value={index + 1}>
                      {nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="admin-form__field">
                Año inicial
                <input
                  type="number"
                  min="2000"
                  max="2100"
                  disabled={rangoBloqueado}
                  value={anioInicio}
                  onChange={(e) => {
                    limpiarResultados()
                    setAnioInicio(e.target.value)
                    setDeseleccionados(new Set())
                  }}
                />
              </label>

              <label className="admin-form__field">
                Mes final
                <select
                  disabled={rangoBloqueado}
                  value={mesFin}
                  onChange={(e) => {
                    limpiarResultados()
                    setMesFin(Number(e.target.value))
                    setDeseleccionados(new Set())
                  }}
                >
                  {NOMBRES_MESES.map((nombre, index) => (
                    <option key={nombre} value={index + 1}>
                      {nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="admin-form__field">
                Año final
                <input
                  type="number"
                  min="2000"
                  max="2100"
                  disabled={rangoBloqueado}
                  value={anioFin}
                  onChange={(e) => {
                    limpiarResultados()
                    setAnioFin(e.target.value)
                    setDeseleccionados(new Set())
                  }}
                />
              </label>
            </div>
          </div>

          <div className="rango-modal__presets">
            <span className="rango-modal__presets-label">Atajos rápidos:</span>
            {!predioInicial && rangoAutomatico && (
              <button
                type="button"
                className="rango-modal__preset-btn"
                disabled={rangoBloqueado}
                onClick={() => aplicarAtajo(rangoAutomatico)}
              >
                Desde el inicio de cada predio
              </button>
            )}
            {atajos.map((atajo) => (
              <button
                key={atajo.id}
                type="button"
                className="rango-modal__preset-btn"
                disabled={rangoBloqueado}
                onClick={() => aplicarAtajo(atajo)}
              >
                {atajo.label}
              </button>
            ))}
          </div>

          {!predioInicial && rangoAutomatico?.recortado && (
            <div className="rango-modal__warning">
              Hay predios que empezaron a facturar hace más de 10 años. Se revisan los
              últimos 120 meses; para los anteriores, elige otro rango.
            </div>
          )}

          {!validacionRango.valido && (
            <div className="entity-feedback entity-feedback--error">
              {validacionRango.error}
            </div>
          )}
        </div>

        {busy && progreso && (
          <div className="rango-modal__progress" role="status" aria-live="polite">
            <div className="rango-modal__progress-text">
              <span>{`Generando ${progreso.actual} de ${progreso.total} · ${progreso.etiqueta}`}</span>
              <span>{`${porcentajeProgreso}%`}</span>
            </div>
            <div className="rango-modal__progress-track">
              <div
                className="rango-modal__progress-fill"
                style={{ width: `${porcentajeProgreso}%` }}
              />
            </div>
          </div>
        )}

        {loteResumen && (
          <div
            className={`entity-feedback ${
              loteResumen.fallidas > 0 || detenido
                ? 'entity-feedback--error'
                : 'entity-feedback--success'
            }`}
            role="status"
          >
            {detenido ? 'Proceso detenido. ' : 'Proceso finalizado. '}
            <strong>{loteResumen.creadas}</strong> creada(s),{' '}
            <strong>{loteResumen.omitidas}</strong> omitida(s) y{' '}
            <strong>{loteResumen.fallidas}</strong> con error.
            {loteResumen.fallidas > 0 &&
              ' Revisa el detalle en la tabla o pulsa "Reintentar fallidas".'}
          </div>
        )}

        {validacionRango.valido && prediosSeleccionados.length > 0 && (
          <div className="rango-modal__stack">
            <div className="rango-modal__kpis">
              <article className="rango-modal__kpi rango-modal__kpi--accent">
                <span>{mostrandoResultados ? 'Facturas del lote' : 'Facturas por generar'}</span>
                <strong>{resumenSeleccion.cantidad}</strong>
              </article>
              <article className="rango-modal__kpi">
                <span>
                  {planActivo.resumen.anterioresAlInicio > 0
                    ? 'Omitidas (facturadas / previas)'
                    : 'Ya facturadas (omitidas)'}
                </span>
                <strong>
                  {planActivo.resumen.yaFacturados +
                    (planActivo.resumen.anterioresAlInicio || 0)}
                </strong>
              </article>
              <article className="rango-modal__kpi">
                <span>Total estimado</span>
                <strong>
                  {moneyFormat(resumenSeleccion.valorEstimado)}
                </strong>
              </article>
            </div>

            {!mostrandoResultados && resumenSeleccion.sinTarifa > 0 && (
              <div className="rango-modal__warning">
                {`${resumenSeleccion.sinTarifa} ${
                  resumenSeleccion.sinTarifa === 1
                    ? 'periodo seleccionado no tiene'
                    : 'periodos seleccionados no tienen'
                } tarifa vigente registrada en el catálogo. Puedes continuar (el backend validará cada factura) o desmarcarlos.`}
              </div>
            )}

            <div className="rango-modal__table-toolbar">
              <strong style={{ fontSize: '0.9rem' }}>
                Vista previa ({formatPeriodoCorto(mesInicio, anioInicio)} →{' '}
                {formatPeriodoCorto(mesFin, anioFin)})
              </strong>
              <div className="rango-modal__table-actions">
                {!mostrandoResultados && planActivo.resumen.pendientes > 0 && (
                  <>
                    <button
                      type="button"
                      className="rango-modal__link-btn"
                      disabled={busy}
                      onClick={seleccionarTodosPendientes}
                    >
                      Marcar pendientes
                    </button>
                    <button
                      type="button"
                      className="rango-modal__link-btn"
                      disabled={busy}
                      onClick={deseleccionarTodosPendientes}
                    >
                      Desmarcar todos
                    </button>
                  </>
                )}
                {(planActivo.resumen.yaFacturados > 0 ||
                  planActivo.resumen.anterioresAlInicio > 0) && (
                  <label className="rango-modal__toggle">
                    <input
                      type="checkbox"
                      checked={ocultarFacturados}
                      onChange={(e) => setOcultarFacturados(e.target.checked)}
                    />
                    {planActivo.resumen.anterioresAlInicio > 0
                      ? 'Ocultar omitidos'
                      : 'Ocultar ya facturados'}
                  </label>
                )}
              </div>
            </div>

            <div className="rango-modal__table-wrap">
              {filasVisibles.length === 0 ? (
                <div className="rango-modal__empty">
                  {planActivo.resumen.anterioresAlInicio > 0 &&
                  planActivo.resumen.yaFacturados === 0
                    ? 'Los periodos del rango seleccionado son anteriores al inicio de facturación del predio.'
                    : 'Todos los periodos disponibles del rango seleccionado ya fueron omitidos o facturados.'}
                </div>
              ) : (
                <table className="entity-table">
                  <thead>
                    <tr>
                      <th style={{ width: '42px' }}>Incluir</th>
                      <th>Predio</th>
                      <th>Periodo</th>
                      <th>Valor estimado</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filasVisibles.map((item) => {
                      const res = resultados[item.key]
                      const noFacturable =
                        item.yaFacturado || item.antesDeInicio
                      const checked =
                        !noFacturable && !deseleccionados.has(item.key)
                      const rowClass =
                        res?.status === 'ok'
                          ? 'rango-modal__row--ok'
                          : res?.status === 'error'
                            ? 'rango-modal__row--error'
                            : noFacturable || !checked
                              ? 'rango-modal__row--muted'
                              : ''

                      return (
                        <tr key={item.key} className={rowClass}>
                          <td>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={
                                noFacturable || busy || mostrandoResultados
                              }
                              onChange={() => toggleItem(item.key)}
                              aria-label={`Incluir ${item.codigoPredio} ${formatPeriodo(item.mes, item.anio)}`}
                            />
                          </td>
                          <td>
                            <strong>{item.codigoPredio}</strong>
                            <div className="rango-modal__subtext">
                              {item.nombrePredio}
                              {scopeType === 'todos' && !predioInicial && item.propietarioNombre
                                ? ` · ${item.propietarioNombre}`
                                : ''}
                            </div>
                          </td>
                          <td>
                            <strong>{formatPeriodo(item.mes, item.anio)}</strong>
                            <div className="rango-modal__subtext">
                              {formatPeriodoCorto(item.mes, item.anio)}
                            </div>
                          </td>
                          <td>
                            {item.yaFacturado && item.valorExistente != null
                              ? moneyFormat(item.valorExistente)
                              : item.antesDeInicio
                                ? 'No aplica'
                                : item.tieneTarifa
                                  ? moneyFormat(item.tarifaValor)
                                  : 'Sin tarifa'}
                          </td>
                          <td>{renderEstadoCelda(item)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {validacionRango.valido && prediosSeleccionados.length === 0 && (
          <div className="rango-modal__empty">
            {scopeType === 'todos'
              ? 'No hay predios registrados.'
              : scopeType === 'predio'
              ? 'Selecciona un predio para ver la vista previa de meses pendientes y ya facturados.'
              : 'Selecciona un suscriptor con predios asociados para ver la vista previa.'}
          </div>
        )}
      </div>
    </AdminModal>
  )
}

export default GenerarFacturasRangoModal
