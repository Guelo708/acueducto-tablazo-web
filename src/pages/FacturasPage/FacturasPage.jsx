import { useEffect, useMemo, useState } from 'react'
import AdminModal from '../../components/AdminModal/AdminModal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog.jsx'
import CobroWhatsAppModal from '../../components/CobroWhatsAppModal/CobroWhatsAppModal.jsx'
import GenerarFacturasRangoModal from '../../components/GenerarFacturasRangoModal/GenerarFacturasRangoModal.jsx'
import PagoConsolidadoModal from '../../components/PagoConsolidadoModal/PagoConsolidadoModal.jsx'
import ReciboModal from '../../components/ReciboModal/ReciboModal.jsx'
import { listarPredios } from '../../services/predioService.js'
import { listarTarifas } from '../../services/tarifaService.js'
import { listarUsuarios } from '../../services/usuarioService.js'
import {
  actualizarFacturasVencidas,
  eliminarFactura,
  generarFactura,
  generarFacturasMensuales,
  listarFacturas,
} from '../../services/facturaService.js'
import {
  listarPagos,
  registrarPago,
  saldoFactura,
} from '../../services/pagoService.js'
import {
  descargarEstadoCuentaPdf,
  descargarFacturaPdf,
} from '../../utils/facturaPdfGenerator.js'
import {
  esPeriodoAnteriorAlInicioFacturacion,
  formatInicioFacturacionPredio,
  normalizarGeneracionMensual,
  obtenerInicioFacturacionPredio,
} from '../../utils/facturacionMasivaUtils.js'
import { fechaHoyColombia } from '../../utils/fechaUtils.js'
import {
  PLANTILLAS_PREDEFINIDAS,
  abrirWhatsAppCobroConsolidado,
  agregarSaldosAFacturas,
  agruparCarteraPorSuscriptor,
  construirMensajeCobroFactura,
  exportarCarteraParaEnvioMasivoCsv,
  exportarContactosWhatsAppVcf,
  formatPeriodo,
  guardarPlantillaActiva,
  moneyFormat,
  obtenerHistorialWhatsApp,
  registrarEnvioWhatsApp,
} from '../../utils/whatsappCobroUtils.js'
import '../../components/EntityManager/EntityManager.css'
import { obtenerUrlPublica } from '../../utils/portalUrl.js'

const paymentMethods = [
  'EFECTIVO',
  'TRANSFERENCIA',
  'NEQUI',
  'TARJETA_DEBITO',
  'TARJETA_CREDITO',
  'DAVIPLATA',
  'RECAUDO_CONVENIO',
]

const money = moneyFormat

const MENSAJE_SIN_SALDOS =
  'No se pudieron actualizar los pagos, así que los saldos no son confiables. El cobro y las exportaciones de cartera quedan desactivados hasta volver a cargarlos.'

// Devuelve null si falla: una lista vacía haría ver como adeudado lo ya pagado.
async function consultarPagos() {
  try {
    const lista = await listarPagos()
    return Array.isArray(lista) ? lista : null
  } catch {
    return null
  }
}

function FacturasPage() {
  const [activeTab, setActiveTab] = useState('cartera')
  const [items, setItems] = useState([])
  const [predios, setPredios] = useState([])
  const [usuarios, setUsuarios] = useState([])
  const [pagos, setPagos] = useState([])
  const [saldosDisponibles, setSaldosDisponibles] = useState(true)
  const [tarifas, setTarifas] = useState([])
  const [usuariosMap, setUsuariosMap] = useState({})
  const [prediosMap, setPrediosMap] = useState({})

  const [filter, setFilter] = useState('')

  const [carteraSearch, setCarteraSearch] = useState('')
  const [carteraFilter, setCarteraFilter] = useState('TODOS')
  const [plantillaKey, setPlantillaKey] = useState('ESTANDAR')
  const [historialWa, setHistorialWa] = useState(() => obtenerHistorialWhatsApp())
  const [selectedSuscriptor, setSelectedSuscriptor] = useState(null)

  const [consolidadoTarget, setConsolidadoTarget] = useState(null)
  const [ultimoConsolidado, setUltimoConsolidado] = useState(null)
  const [reciboModalState, setReciboModalState] = useState(null)

  const [modal, setModal] = useState(null)
  const [modalResult, setModalResult] = useState(null)
  const [showRangoModal, setShowRangoModal] = useState(false)
  const [showCobroWhatsApp, setShowCobroWhatsApp] = useState(false)
  const [resultadoModal, setResultadoModal] = useState(null)
  const [detail, setDetail] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [paying, setPaying] = useState(null)
  const [payBalance, setPayBalance] = useState(null)
  const [payModalResult, setPayModalResult] = useState(null)
  const [form, setForm] = useState({
    predioId: '',
    mes: new Date().getMonth() + 1,
    anio: new Date().getFullYear(),
  })
  const [payForm, setPayForm] = useState({
    valorPagado: '',
    fechaPago: fechaHoyColombia(),
    metodoPago: 'EFECTIVO',
    observacion: '',
  })
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  function hidratarCatalogos(listaPredios, listaUsuarios) {
    const uMap = {}
    if (Array.isArray(listaUsuarios)) {
      listaUsuarios.forEach((u) => {
        if (u.cedula) uMap[String(u.cedula)] = u
      })
    }
    setUsuariosMap(uMap)

    const pMap = {}
    if (Array.isArray(listaPredios)) {
      listaPredios.forEach((p) => {
        if (p.codigoPredio) pMap[p.codigoPredio] = p
      })
    }
    setPrediosMap(pMap)
  }

  async function cargarDatos(showLoading = false) {
    try {
      if (showLoading) setLoading(true)
      const [facturas, listaPredios, listaUsuarios, listaPagos, listaTarifas] =
        await Promise.all([
          listarFacturas(),
          listarPredios(),
          listarUsuarios().catch(() => []),
          consultarPagos(),
          listarTarifas().catch(() => []),
        ])
      const fArr = Array.isArray(facturas) ? facturas : []
      const pArr = Array.isArray(listaPredios) ? listaPredios : []
      const uArr = Array.isArray(listaUsuarios) ? listaUsuarios : []
      const pgArr = listaPagos ?? []
      const tArr = Array.isArray(listaTarifas) ? listaTarifas : []

      setItems(fArr)
      setPredios(pArr)
      setUsuarios(uArr)
      setPagos(pgArr)
      setSaldosDisponibles(listaPagos !== null)
      setError('')
      setTarifas(tArr)
      hidratarCatalogos(pArr, uArr)
    } catch (e) {
      setError(e.message)
      setSaldosDisponibles(false)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function initialLoad() {
      try {
        const [facturas, listaPredios, listaUsuarios, listaPagos, listaTarifas] =
          await Promise.all([
            listarFacturas(),
            listarPredios(),
            listarUsuarios().catch(() => []),
            consultarPagos(),
            listarTarifas().catch(() => []),
          ])
        if (active) {
          const fArr = Array.isArray(facturas) ? facturas : []
          const pArr = Array.isArray(listaPredios) ? listaPredios : []
          const uArr = Array.isArray(listaUsuarios) ? listaUsuarios : []
          const pgArr = listaPagos ?? []
          const tArr = Array.isArray(listaTarifas) ? listaTarifas : []

          setItems(fArr)
          setPredios(pArr)
          setUsuarios(uArr)
          setPagos(pgArr)
          setSaldosDisponibles(listaPagos !== null)
          setTarifas(tArr)
          hidratarCatalogos(pArr, uArr)
        }
      } catch (e) {
        if (active) {
          setError(e.message)
          setSaldosDisponibles(false)
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    initialLoad()

    return () => {
      active = false
    }
  }, [])

  const facturasConSaldo = useMemo(
    () => (saldosDisponibles ? agregarSaldosAFacturas(items, pagos) : items),
    [items, pagos, saldosDisponibles],
  )

  const carteraAgrupada = useMemo(
    () =>
      agruparCarteraPorSuscriptor({
        facturas: saldosDisponibles ? facturasConSaldo : [],
        usuariosMap,
        prediosMap,
      }),
    [facturasConSaldo, saldosDisponibles, usuariosMap, prediosMap],
  )

  const carteraFiltrada = useMemo(() => {
    const q = carteraSearch.trim().toLowerCase()
    return carteraAgrupada.filter((g) => {
      if (carteraFilter === 'VENCIDAS' && g.cantidadVencidas === 0) return false
      if (carteraFilter === 'CON_CELULAR' && !g.tieneCelularValido) return false
      if (carteraFilter === 'SIN_CELULAR' && g.tieneCelularValido) return false
      if (carteraFilter === 'PENDIENTE_CONTACTO' && historialWa[g.cedula]) return false
      if (carteraFilter === 'CONTACTADOS' && !historialWa[g.cedula]) return false

      if (!q) return true
      return (
        g.titular.toLowerCase().includes(q) ||
        g.cedula.toLowerCase().includes(q) ||
        g.celularRaw.toLowerCase().includes(q) ||
        g.predios.some((p) => p.toLowerCase().includes(q))
      )
    })
  }, [carteraAgrupada, carteraSearch, carteraFilter, historialWa])

  const kpisCartera = useMemo(() => {
    const totalAdeudado = carteraAgrupada.reduce(
      (acc, g) => acc + g.totalAdeudado,
      0,
    )
    const contactadosCount = carteraAgrupada.filter(
      (g) => Boolean(historialWa[g.cedula]),
    ).length
    return {
      suscriptoresConSaldo: carteraAgrupada.length,
      totalAdeudado,
      contactadosCount,
    }
  }, [carteraAgrupada, historialWa])

  const shown = useMemo(
    () => facturasConSaldo.filter((x) => !filter || x.estado === filter),
    [facturasConSaldo, filter],
  )

  const selectedPredioFactura = useMemo(
    () => predios.find((p) => String(p.id) === String(form.predioId)) || null,
    [predios, form.predioId],
  )

  const inicioFacturacionPredioSeleccionado = useMemo(
    () => obtenerInicioFacturacionPredio(selectedPredioFactura),
    [selectedPredioFactura],
  )

  const periodoAnteriorAlInicioSeleccionado = useMemo(() => {
    if (!inicioFacturacionPredioSeleccionado) return false
    const mesNum = Number(form.mes)
    const anioNum = Number(form.anio)
    if (!Number.isInteger(mesNum) || !Number.isInteger(anioNum)) return false
    return esPeriodoAnteriorAlInicioFacturacion(
      inicioFacturacionPredioSeleccionado,
      mesNum,
      anioNum,
    )
  }, [inicioFacturacionPredioSeleccionado, form.mes, form.anio])

  function handleCambiarPlantilla(nuevaKey) {
    setPlantillaKey(nuevaKey)
    const tpl = PLANTILLAS_PREDEFINIDAS[nuevaKey]
    if (tpl) {
      guardarPlantillaActiva(tpl.texto)
    }
  }

  function handleCobroConsolidadoWhatsApp(grupo) {
    const tpl = PLANTILLAS_PREDEFINIDAS[plantillaKey]?.texto || null
    abrirWhatsAppCobroConsolidado(grupo, tpl, false)
    const actualizado = registrarEnvioWhatsApp(grupo.cedula, {
      metodo: 'whatsapp_web',
      total: grupo.totalAdeudado,
      titular: grupo.titular,
    })
    setHistorialWa({ ...actualizado })
  }

  function abrirComprobanteConsolidadoUltimo() {
    if (!ultimoConsolidado) return
    const lista = ultimoConsolidado.resultado.pagosGenerados || []
    if (lista.length === 0) return
    const principal = lista[0]
    setReciboModalState({
      pago: {
        ...principal,
        celular: ultimoConsolidado.grupo?.celularRaw || '',
      },
      pagosConsolidados: lista,
    })
  }

  async function handlePagoConsolidadoExitoso({ resultado, grupo }) {
    setConsolidadoTarget(null)
    setSelectedSuscriptor(null)
    setUltimoConsolidado({ resultado, grupo })

    setFeedback(
      `Consignación de ${money(resultado.valorTotalConsignado)} aplicada a ${resultado.nombrePropietario}: ${resultado.facturasSaldadasCount} factura(s) saldadas` +
        (resultado.facturasAbonadasParcialCount > 0
          ? ` y ${resultado.facturasAbonadasParcialCount} abono(s) parcial(es). `
          : '. ') +
        `Saldo restante: ${money(resultado.deudaTotalRestante)}.`,
    )

    if (
      Array.isArray(resultado.pagosGenerados) &&
      resultado.pagosGenerados.length > 0
    ) {
      const principal = resultado.pagosGenerados[0]
      setReciboModalState({
        pago: {
          ...principal,
          celular: grupo?.celularRaw || '',
        },
        pagosConsolidados: resultado.pagosGenerados,
      })
    }

    await cargarDatos(false)
  }

  function handleEnviarConfirmacionConsolidadoWhatsApp() {
    if (!ultimoConsolidado) return
    const { grupo, resultado } = ultimoConsolidado
    const urlPortal = `${obtenerUrlPublica()}/consulta`

    const msg =
      `Hola *${resultado.nombrePropietario}*, cordial saludo del *Acueducto Vereda El Tablazo*.\n\n` +
      `Confirmamos el registro de su pago consolidado por valor de *${money(resultado.valorTotalConsignado)}*:\n` +
      `• Facturas saldadas (más antiguas): *${resultado.facturasSaldadasCount}*\n` +
      (resultado.facturasAbonadasParcialCount > 0
        ? `• Facturas con abono parcial: *${resultado.facturasAbonadasParcialCount}*\n`
        : '') +
      `• Saldo pendiente actualizado: *${money(resultado.deudaTotalRestante)}*\n\n` +
      `Puede verificar sus recibos oficiales y estado de cuenta actualizado aquí:\n${urlPortal}\n\n` +
      `¡Muchas gracias por su pago!`

    abrirWhatsAppCobroConsolidado(grupo, msg, true)
    const actualizado = registrarEnvioWhatsApp(grupo.cedula, {
      metodo: 'confirmacion_pago',
      total: resultado.deudaTotalRestante,
      titular: resultado.nombrePropietario,
    })
    setHistorialWa({ ...actualizado })
  }

  async function handleDescargarEstadoConsolidado(grupo) {
    try {
      await descargarEstadoCuentaPdf({
        titular: grupo.titular,
        cedula: grupo.cedula,
        totalAdeudado: grupo.totalAdeudado,
        facturasPendientes: grupo.facturasPendientes,
      })
    } catch (err) {
      setResultadoModal({
        type: 'error',
        title: 'Error al generar PDF',
        message: `No se pudo generar el estado de cuenta PDF: ${err.message}`,
      })
    }
  }

  function handleExportarVcf() {
    const exportados = exportarContactosWhatsAppVcf(usuarios, predios)
    if (exportados === 0) {
      setResultadoModal({
        type: 'error',
        title: 'Exportación de contactos (.vcf)',
        message:
          'No se encontraron suscriptores con número celular válido para exportar.',
      })
      return
    }
    setResultadoModal({
      type: 'success',
      title: 'Contactos exportados (.vcf)',
      message: `Se descargó el archivo .vcf con ${exportados} contactos listos para importar al teléfono y crear tu Lista de Difusión en WhatsApp.`,
    })
  }

  function handleExportarCsv() {
    const tpl = PLANTILLAS_PREDEFINIDAS[plantillaKey]?.texto || null
    const exportados = exportarCarteraParaEnvioMasivoCsv(carteraFiltrada, tpl)
    setResultadoModal({
      type: 'success',
      title: 'Cartera exportada (.csv)',
      message: `Se exportaron ${exportados} registros de cartera en formato CSV con mensajes personalizados.`,
    })
  }

  function enviarCobroWhatsApp(factura) {
    const suscriptor = usuariosMap[factura.cedulaPropietario]
    const celularRaw = suscriptor?.celular
      ? suscriptor.celular.replace(/\D/g, '')
      : ''
    const urlPortal = `${obtenerUrlPublica()}/consulta`
    const texto = encodeURIComponent(
      construirMensajeCobroFactura(factura, { urlPortal }),
    )

    if (celularRaw.length >= 10) {
      const telefono = celularRaw.startsWith('57')
        ? celularRaw
        : `57${celularRaw}`
      window.open(
        `https://wa.me/${telefono}?text=${texto}`,
        '_blank',
        'noopener,noreferrer',
      )
    } else {
      window.open(`https://wa.me/?text=${texto}`, '_blank', 'noopener,noreferrer')
    }
  }

  async function handleDescargarPdf(factura) {
    try {
      await descargarFacturaPdf(factura)
    } catch (err) {
      setResultadoModal({
        type: 'error',
        title: 'Error al generar PDF',
        message: `No se pudo generar el PDF: ${err.message}`,
      })
    }
  }

  function openGenerateModal(mode) {
    setModalResult(null)
    setModal(mode)
  }

  function closeGenerateModal() {
    if (busy) return
    setModal(null)
    setModalResult(null)
  }

  async function generate(e) {
    e.preventDefault()
    try {
      setBusy(true)
      setModalResult(null)
      const periodoTexto = formatPeriodo(form.mes, form.anio)
      if (modal === 'monthly') {
        const data = await generarFacturasMensuales(
          Number(form.mes),
          Number(form.anio),
        )
        const { generadas, omitidos } = normalizarGeneracionMensual(data)
        const cantidad = generadas.length
        setModalResult({
          type: cantidad === 0 && omitidos.length > 0 ? 'error' : 'success',
          message: `${cantidad} ${cantidad === 1 ? 'factura generada' : 'facturas generadas'} para el periodo ${periodoTexto}.`,
          omitidos,
        })
        await cargarDatos(false)
      } else {
        const predioSeleccionado = predios.find(
          (p) => String(p.id) === String(form.predioId),
        )
        await generarFactura({
          predioId: Number(form.predioId),
          mes: Number(form.mes),
          anio: Number(form.anio),
        })
        const detallePredio = predioSeleccionado
          ? `${predioSeleccionado.codigoPredio} · ${predioSeleccionado.nombrePredio}`
          : 'el predio seleccionado'
        setModalResult({
          type: 'success',
          message: `Factura generada correctamente para ${detallePredio} (${periodoTexto}).`,
        })
        await cargarDatos(false)
      }
    } catch (err) {
      setModalResult({
        type: 'error',
        message: err.message || 'No fue posible generar la factura.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function handleFacturasRangoGeneradas() {
    await cargarDatos(false)
  }

  async function updateOverdue() {
    try {
      setBusy(true)
      const count = await actualizarFacturasVencidas()
      await cargarDatos(false)
      setResultadoModal({
        type: 'success',
        title: 'Facturas vencidas actualizadas',
        message: `${count} ${count === 1 ? 'factura actualizada' : 'facturas actualizadas'}.`,
      })
    } catch (err) {
      setResultadoModal({
        type: 'error',
        title: 'Error al actualizar vencidas',
        message: err.message || 'No fue posible actualizar las facturas vencidas.',
      })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    try {
      setBusy(true)
      setDeleteError('')
      const info = `${deleting.codigoPredio} (${deleting.mes}/${deleting.anio})`
      await eliminarFactura(deleting.id)
      setItems((c) => c.filter((x) => x.id !== deleting.id))
      setDeleting(null)
      setResultadoModal({
        type: 'success',
        title: 'Factura eliminada',
        message: `La factura ${info} se eliminó correctamente.`,
      })
    } catch (err) {
      setDeleteError(err.message || 'No fue posible eliminar la factura.')
    } finally {
      setBusy(false)
    }
  }

  async function openPayModal(factura) {
    setPaying(factura)
    setPayBalance(null)
    setPayModalResult(null)
    setPayForm({
      valorPagado: factura.saldoPendiente ?? '',
      fechaPago: fechaHoyColombia(),
      metodoPago: 'EFECTIVO',
      observacion: '',
    })

    try {
      const balance = await saldoFactura(factura.id)
      setPayBalance(balance)
      if (typeof balance === 'number' && balance > 0) {
        setPayForm((prev) => ({ ...prev, valorPagado: balance }))
      }
    } catch {
      setPayBalance(factura.saldoPendiente ?? 'NO_DISPONIBLE')
    }
  }

  async function handlePaySubmit(e) {
    e.preventDefault()
    try {
      setBusy(true)
      setPayModalResult(null)
      await registrarPago({
        facturaId: Number(paying.id),
        valorPagado: Number(payForm.valorPagado),
        fechaPago: payForm.fechaPago,
        metodoPago: payForm.metodoPago,
        observacion: payForm.observacion || null,
      })
      const facturaInfo = `${paying.codigoPredio} (${paying.mes}/${paying.anio})`
      setSelectedSuscriptor(null)
      setPayModalResult({
        type: 'success',
        message: `Pago de ${money(payForm.valorPagado)} registrado con éxito para la factura ${facturaInfo}.`,
      })
      await cargarDatos(false)
    } catch (err) {
      setPayModalResult({
        type: 'error',
        message: err.message || 'No fue posible registrar el pago.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="entity-page">
      <header className="entity-hero">
        <div>
          <span className="entity-hero__eyebrow">
            Gestión administrativa · Recaudo y Cobranza
          </span>
          <h1>Facturación, Consignaciones y WhatsApp</h1>
          <p>
            Paga varias facturas en una sola consignación (empezando por la más antigua), cobra por WhatsApp en 1 clic o administra facturas individuales.
          </p>
        </div>
        <div className="entity-actions">
          <button
            className="admin-button admin-button--primary"
            onClick={() => openGenerateModal('single')}
            type="button"
          >
            Generar factura
          </button>
          <button
            className="admin-button admin-button--secondary"
            onClick={() => setShowRangoModal(true)}
            type="button"
          >
            Generar por rango
          </button>
          <button
            className="admin-button admin-button--secondary"
            onClick={() => openGenerateModal('monthly')}
            type="button"
          >
            Generación mensual
          </button>
        </div>
      </header>

      {feedback && (
        <div
          className="entity-feedback entity-feedback--success"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <span>{feedback}</span>
          {ultimoConsolidado && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={abrirComprobanteConsolidadoUltimo}
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: 'var(--radius-small)',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  border: '1px solid #0033A0',
                  backgroundColor: '#0033A0',
                  color: '#ffffff',
                }}
              >
                {`Comprobante consolidado (${money(ultimoConsolidado.resultado.valorTotalConsignado)})`}
              </button>
              <button
                type="button"
                onClick={handleEnviarConfirmacionConsolidadoWhatsApp}
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: 'var(--radius-small)',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  border: '1px solid #15803d',
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                }}
              >
                Enviar resumen por WhatsApp
              </button>
            </div>
          )}
        </div>
      )}
      {error && (
        <div className="entity-feedback entity-feedback--error">{error}</div>
      )}
      {!saldosDisponibles && !loading && (
        <div className="entity-feedback entity-feedback--error" role="alert">
          <p style={{ margin: '0 0 0.75rem' }}>{MENSAJE_SIN_SALDOS}</p>
          <button
            className="admin-button admin-button--secondary"
            type="button"
            onClick={() => cargarDatos(true)}
          >
            Reintentar
          </button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
          <button
            type="button"
            onClick={() => setActiveTab('cartera')}
            style={{
              padding: '0.7rem 1.15rem',
              borderRadius: 'var(--radius-small)',
              fontWeight: 800,
              fontSize: '0.92rem',
              cursor: 'pointer',
              border:
                activeTab === 'cartera'
                  ? '2px solid #0033A0'
                  : '1px solid var(--theme-border)',
              backgroundColor:
                activeTab === 'cartera' ? '#0033A0' : 'var(--theme-surface)',
              color:
                activeTab === 'cartera' ? '#ffffff' : 'var(--theme-text-strong)',
            }}
          >
            {`Cobro y Consignación por Suscriptor (${saldosDisponibles ? carteraAgrupada.length : '—'})`}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('historial')}
            style={{
              padding: '0.7rem 1.15rem',
              borderRadius: 'var(--radius-small)',
              fontWeight: 800,
              fontSize: '0.92rem',
              cursor: 'pointer',
              border:
                activeTab === 'historial'
                  ? '2px solid #0033A0'
                  : '1px solid var(--theme-border)',
              backgroundColor:
                activeTab === 'historial' ? '#0033A0' : 'var(--theme-surface)',
              color:
                activeTab === 'historial'
                  ? '#ffffff'
                  : 'var(--theme-text-strong)',
            }}
          >
            {`Todas las Facturas (${items.length})`}
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
          <button
            className="admin-button admin-button--primary"
            type="button"
            onClick={() => setShowCobroWhatsApp(true)}
          >
            Cobrar a todos por WhatsApp
          </button>

          <button
            type="button"
            onClick={handleExportarCsv}
            disabled={loading || !saldosDisponibles}
            style={{
              padding: '0.7rem 1rem',
              borderRadius: 'var(--radius-small)',
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: 'pointer',
              border: '1px solid #0033A0',
              backgroundColor: 'var(--theme-surface)',
              color: '#0033A0',
            }}
            title="Exportar cartera agrupada a CSV con mensajes y enlaces directos de WhatsApp"
          >
            Exportar cartera (.csv)
          </button>

          <button
            type="button"
            onClick={handleExportarVcf}
            style={{
              padding: '0.7rem 1rem',
              borderRadius: 'var(--radius-small)',
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: 'pointer',
              border: '1px solid #15803d',
              backgroundColor: '#16a34a',
              color: '#ffffff',
            }}
            title="Descarga un archivo .vcf con todos los celulares para importarlos al teléfono y crear una Lista de Difusión en WhatsApp"
          >
            Exportar contactos (.vcf)
          </button>
        </div>
      </div>

      {activeTab === 'cartera' ? (
        <>
          <div className="entity-kpis">
            <article className="entity-kpi">
              <span>Suscriptores con saldo pendiente</span>
              <strong>
                {saldosDisponibles ? kpisCartera.suscriptoresConSaldo : 'No disponible'}
              </strong>
            </article>
            <article className="entity-kpi">
              <span>Cartera total acumulada</span>
              <strong>
                {saldosDisponibles ? money(kpisCartera.totalAdeudado) : 'No disponible'}
              </strong>
            </article>
            <article className="entity-kpi">
              <span>Contactados por WhatsApp</span>
              <strong>
                {saldosDisponibles
                  ? `${kpisCartera.contactadosCount} / ${kpisCartera.suscriptoresConSaldo}`
                  : 'No disponible'}
              </strong>
            </article>
          </div>

          <div className="entity-toolbar" style={{ flexWrap: 'wrap' }}>
            <label className="entity-toolbar__field" style={{ flex: '1 1 260px' }}>
              Buscar suscriptor, cédula, celular o predio
              <input
                type="search"
                value={carteraSearch}
                onChange={(e) => setCarteraSearch(e.target.value)}
                placeholder="Ej: 12345678, Juan Pérez, 310... o PR-001"
              />
            </label>

            <label
              className="entity-toolbar__field"
              style={{ maxWidth: '230px' }}
            >
              Filtro de cartera
              <select
                value={carteraFilter}
                onChange={(e) => setCarteraFilter(e.target.value)}
              >
                <option value="TODOS">Todos con saldo</option>
                <option value="VENCIDAS">Con facturas vencidas</option>
                <option value="PENDIENTE_CONTACTO">Sin contactar aún</option>
                <option value="CONTACTADOS">Ya contactados</option>
                <option value="CON_CELULAR">Con WhatsApp válido</option>
                <option value="SIN_CELULAR">Sin celular registrado</option>
              </select>
            </label>

            <label
              className="entity-toolbar__field"
              style={{ maxWidth: '250px' }}
            >
              Plantilla de mensaje WhatsApp
              <select
                value={plantillaKey}
                onChange={(e) => handleCambiarPlantilla(e.target.value)}
              >
                {Object.values(PLANTILLAS_PREDEFINIDAS).map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.nombre}
                  </option>
                ))}
              </select>
            </label>

            <button
              className="admin-button admin-button--secondary"
              onClick={updateOverdue}
              disabled={busy}
              type="button"
            >
              Actualizar vencidas
            </button>
          </div>

          <div className="entity-panel">
            {loading ? (
              <div className="entity-state">
                Consolidando cartera por suscriptor...
              </div>
            ) : !saldosDisponibles ? (
              <div className="entity-state">
                Cartera no disponible: faltan los pagos registrados.
              </div>
            ) : carteraFiltrada.length === 0 ? (
              <div className="entity-state">
                No hay suscriptores pendientes para los filtros seleccionados.
              </div>
            ) : (
              <div className="entity-table-wrap">
                <table className="entity-table">
                  <thead>
                    <tr>
                      <th>Suscriptor</th>
                      <th>Celular</th>
                      <th>Predio(s)</th>
                      <th>Facturas pendientes</th>
                      <th>Saldo consolidado</th>
                      <th>Acciones rápidas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {carteraFiltrada.map((g) => {
                      const registroContacto = historialWa[g.cedula]
                      return (
                        <tr key={g.cedula}>
                          <td>
                            <strong>{g.titular}</strong>
                            <div
                              style={{
                                fontSize: '0.8rem',
                                color: 'var(--theme-text-muted)',
                              }}
                            >
                              CC: {g.cedula}
                            </div>
                          </td>
                          <td>
                            {g.tieneCelularValido ? (
                              <span style={{ fontWeight: 700 }}>
                                {g.celularDisplay}
                              </span>
                            ) : (
                              <span className="status-badge status-badge--VENCIDA">
                                Sin celular
                              </span>
                            )}
                          </td>
                          <td>{g.predios.join(', ') || 'No asociado'}</td>
                          <td>
                            <div>
                              <strong>
                                {g.cantidadFacturas}{' '}
                                {g.cantidadFacturas === 1
                                  ? 'factura'
                                  : 'facturas'}
                              </strong>{' '}
                              <span
                                style={{
                                  fontSize: '0.82rem',
                                  color: 'var(--theme-text-muted)',
                                }}
                              >
                                ({g.periodoDesde}
                                {g.cantidadFacturas > 1
                                  ? ` → ${g.periodoHasta}`
                                  : ''}
                                )
                              </span>
                            </div>
                            {g.cantidadVencidas > 0 && (
                              <span
                                className="status-badge status-badge--VENCIDA"
                                style={{ marginTop: '0.25rem' }}
                              >
                                {g.cantidadVencidas}{' '}
                                {g.cantidadVencidas === 1
                                  ? 'vencida'
                                  : 'vencidas'}
                              </span>
                            )}
                          </td>
                          <td>
                            <strong
                              style={{
                                fontSize: '1.02rem',
                                color: 'var(--theme-text-strong)',
                              }}
                            >
                              {money(g.totalAdeudado)}
                            </strong>
                          </td>
                          <td>
                            <div className="entity-actions">
                              <button
                                className="success"
                                type="button"
                                onClick={() => setConsolidadoTarget(g)}
                                title="Pagar varias facturas pendientes de este suscriptor en una sola consignación"
                              >
                                Consignar
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleCobroConsolidadoWhatsApp(g)
                                }
                                style={{
                                  backgroundColor: registroContacto
                                    ? '#15803d'
                                    : '#16a34a',
                                  color: '#ffffff',
                                  borderColor: '#15803d',
                                }}
                                title={
                                  registroContacto
                                    ? `Contactado el ${new Date(registroContacto.contactadoAt).toLocaleDateString('es-CO')}`
                                    : 'Abrir WhatsApp con el mensaje consolidado y enlace de consulta'
                                }
                              >
                                {registroContacto ? 'WhatsApp ✓' : 'WhatsApp'}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handleDescargarEstadoConsolidado(g)
                                }
                                style={{
                                  backgroundColor: '#0033A0',
                                  color: '#ffffff',
                                  borderColor: '#0033A0',
                                }}
                                title="Descargar Estado de Cuenta Consolidado en PDF"
                              >
                                Estado PDF
                              </button>

                              <button
                                type="button"
                                onClick={() => setSelectedSuscriptor(g)}
                              >
                                Detalle
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="entity-toolbar">
            <label className="entity-toolbar__field">
              Estado
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Todos</option>
                {['PENDIENTE', 'PARCIAL', 'PAGADA', 'VENCIDA'].map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="admin-button admin-button--secondary"
              onClick={updateOverdue}
              disabled={busy}
              type="button"
            >
              Actualizar vencidas
            </button>
          </div>

          <div className="entity-panel">
            {loading ? (
              <div className="entity-state">Consultando...</div>
            ) : (
              <div className="entity-table-wrap">
                <table className="entity-table">
                  <thead>
                    <tr>
                      <th>Predio</th>
                      <th>Propietario</th>
                      <th>Periodo</th>
                      <th>Valor</th>
                      <th>Vencimiento</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((x) => (
                      <tr key={x.id}>
                        <td>{x.codigoPredio}</td>
                        <td>{x.nombrePropietario}</td>
                        <td>
                          {x.mes}/{x.anio}
                        </td>
                        <td>{money(x.valorFactura)}</td>
                        <td>{x.fechaVencimiento}</td>
                        <td>
                          <span
                            className={`status-badge status-badge--${x.estado}`}
                          >
                            {x.estado}
                          </span>
                          {x.estado !== 'PAGADA' && x.totalAbonado > 0 && (
                            <div
                              style={{
                                marginTop: '0.25rem',
                                fontSize: '0.8rem',
                                color: 'var(--theme-text-muted)',
                              }}
                            >
                              {`Abonado ${money(x.totalAbonado)}`}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="entity-actions">
                            <button type="button" onClick={() => setDetail(x)}>
                              Ver
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDescargarPdf(x)}
                              disabled={!saldosDisponibles}
                              style={{
                                backgroundColor: '#0033A0',
                                color: '#ffffff',
                                borderColor: '#0033A0',
                              }}
                              title="Descargar factura en PDF para imprimir o adjuntar en WhatsApp"
                            >
                              PDF
                            </button>
                            {x.estado !== 'PAGADA' && (
                              <button
                                type="button"
                                onClick={() => enviarCobroWhatsApp(x)}
                                disabled={!saldosDisponibles}
                                style={{
                                  backgroundColor: '#16a34a',
                                  color: '#ffffff',
                                  borderColor: '#16a34a',
                                }}
                                title="Enviar recordatorio de cobro por WhatsApp"
                              >
                                WhatsApp
                              </button>
                            )}
                            <button
                              className="success"
                              type="button"
                              disabled={x.estado === 'PAGADA'}
                              onClick={() => openPayModal(x)}
                              title={
                                x.estado === 'PAGADA'
                                  ? 'Factura completamente pagada'
                                  : 'Registrar pago individual'
                              }
                            >
                              Pagar
                            </button>
                            {!(x.totalAbonado > 0) && (
                              <button
                                className="danger"
                                type="button"
                                onClick={() => {
                                  setDeleteError('')
                                  setDeleting(x)
                                }}
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <PagoConsolidadoModal
        isOpen={Boolean(consolidadoTarget)}
        suscriptorPreseleccionado={consolidadoTarget}
        onClose={() => setConsolidadoTarget(null)}
        onSuccess={handlePagoConsolidadoExitoso}
      />

      {showCobroWhatsApp && (
        <CobroWhatsAppModal onClose={() => setShowCobroWhatsApp(false)} />
      )}

      {showRangoModal && (
        <GenerarFacturasRangoModal
          predios={predios}
          usuarios={usuarios}
          facturas={items}
          tarifas={tarifas}
          onClose={() => setShowRangoModal(false)}
          onSuccess={handleFacturasRangoGeneradas}
        />
      )}

      {reciboModalState && (
        <ReciboModal
          pago={reciboModalState.pago}
          pagosConsolidados={reciboModalState.pagosConsolidados}
          onClose={() => setReciboModalState(null)}
        />
      )}

      {selectedSuscriptor && (
        <AdminModal
          title={`Cartera de ${selectedSuscriptor.titular}`}
          onClose={() => setSelectedSuscriptor(null)}
          actions={
            <>
              <button
                className="admin-button admin-button--secondary"
                onClick={() => setSelectedSuscriptor(null)}
                type="button"
              >
                Cerrar
              </button>
              <button
                className="admin-button admin-button--primary"
                onClick={() =>
                  handleDescargarEstadoConsolidado(selectedSuscriptor)
                }
                type="button"
              >
                Descargar Estado PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCobroConsolidadoWhatsApp(selectedSuscriptor)
                }
                style={{
                  padding: '0.75rem 1.1rem',
                  borderRadius: 'var(--radius-small)',
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: '1px solid #15803d',
                  backgroundColor: '#16a34a',
                  color: '#ffffff',
                }}
              >
                Cobrar por WhatsApp
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedSuscriptor
                  setSelectedSuscriptor(null)
                  setConsolidadoTarget(target)
                }}
                style={{
                  padding: '0.75rem 1.1rem',
                  borderRadius: 'var(--radius-small)',
                  fontWeight: 800,
                  cursor: 'pointer',
                  border: '1px solid #0033A0',
                  backgroundColor: '#0033A0',
                  color: '#ffffff',
                }}
              >
                Pagar varias facturas en una sola consignación
              </button>
            </>
          }
        >
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.9rem',
              background: 'var(--theme-surface-soft)',
              borderRadius: 'var(--radius-small)',
              border: '1px solid var(--theme-border)',
            }}
          >
            <p style={{ margin: '0 0 0.3rem' }}>
              <strong>Cédula:</strong> {selectedSuscriptor.cedula} ·{' '}
              <strong>Celular:</strong> {selectedSuscriptor.celularDisplay}
            </p>
            <p style={{ margin: 0 }}>
              <strong>
                Total adeudado ({selectedSuscriptor.cantidadFacturas} facturas):
              </strong>{' '}
              {money(selectedSuscriptor.totalAdeudado)}
            </p>
          </div>

          <div className="entity-table-wrap">
            <table className="entity-table">
              <thead>
                <tr>
                  <th>Predio</th>
                  <th>Periodo</th>
                  <th>Vencimiento</th>
                  <th>Estado</th>
                  <th>Saldo</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {selectedSuscriptor.facturasPendientes.map((f) => (
                  <tr key={f.id}>
                    <td>{f.codigoPredio}</td>
                    <td>{formatPeriodo(f.mes, f.anio)}</td>
                    <td>{f.fechaVencimiento}</td>
                    <td>
                      <span className={`status-badge status-badge--${f.estado}`}>
                        {f.estado}
                      </span>
                    </td>
                    <td>{money(f.saldoPendiente)}</td>
                    <td>
                      <div className="entity-actions">
                        <button
                          type="button"
                          onClick={() => handleDescargarPdf(f)}
                        >
                          PDF
                        </button>
                        <button
                          className="success"
                          type="button"
                          onClick={() => openPayModal(f)}
                        >
                          Pagar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AdminModal>
      )}

      {modal && (
        <AdminModal
          title={
            modal === 'monthly'
              ? 'Generar facturas mensuales'
              : 'Generar factura'
          }
          onClose={closeGenerateModal}
          actions={
            modalResult?.type === 'success' ? (
              <>
                <button
                  className="admin-button admin-button--secondary"
                  onClick={() => setModalResult(null)}
                  type="button"
                >
                  {modal === 'monthly' ? 'Generar otro periodo' : 'Generar otra'}
                </button>
                <button
                  className="admin-button admin-button--primary"
                  onClick={closeGenerateModal}
                  type="button"
                >
                  Cerrar
                </button>
              </>
            ) : (
              <>
                <button
                  className="admin-button admin-button--secondary"
                  onClick={closeGenerateModal}
                  type="button"
                  disabled={busy}
                >
                  Cancelar
                </button>
                <button
                  className="admin-button admin-button--primary"
                  type="submit"
                  form="factura-form"
                  disabled={
                    busy ||
                    (modal === 'single' && periodoAnteriorAlInicioSeleccionado)
                  }
                >
                  {busy ? 'Generando...' : 'Generar'}
                </button>
              </>
            )
          }
        >
          {modalResult && (
            <div
              className={`entity-feedback ${
                modalResult.type === 'success'
                  ? 'entity-feedback--success'
                  : 'entity-feedback--error'
              }`}
              role={modalResult.type === 'success' ? 'status' : 'alert'}
              style={{ marginBottom: '1rem' }}
            >
              {modalResult.message}
            </div>
          )}
          {modalResult?.omitidos?.length > 0 && (
            <div
              className="entity-feedback entity-feedback--error"
              role="alert"
              style={{ marginBottom: '1rem' }}
            >
              <strong>
                {modalResult.omitidos.length === 1
                  ? '1 predio no se pudo facturar:'
                  : `${modalResult.omitidos.length} predios no se pudieron facturar:`}
              </strong>
              <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem' }}>
                {modalResult.omitidos.map((o) => (
                  <li key={o.predioId}>{`${o.codigoPredio}: ${o.motivo}`}</li>
                ))}
              </ul>
            </div>
          )}

          {modalResult?.type !== 'success' && (
            <form id="factura-form" className="admin-form" onSubmit={generate}>
              <div className="admin-form__grid">
                {modal === 'single' && (
                  <label className="admin-form__field admin-form__field--full">
                    Predio
                    <select
                      required
                      disabled={busy}
                      value={form.predioId}
                      onChange={(e) => {
                        setModalResult(null)
                        setForm({ ...form, predioId: e.target.value })
                      }}
                    >
                      <option value="">Selecciona</option>
                      {predios.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.codigoPredio} · {p.nombrePredio}
                        </option>
                      ))}
                    </select>
                    {selectedPredioFactura && inicioFacturacionPredioSeleccionado && (
                      <span
                        role="status"
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 500,
                          color: periodoAnteriorAlInicioSeleccionado
                            ? 'var(--color-danger, #b42318)'
                            : 'var(--theme-text-muted)',
                        }}
                      >
                        {periodoAnteriorAlInicioSeleccionado
                          ? `Este predio inicia facturación en ${formatInicioFacturacionPredio(selectedPredioFactura)}. Elige ese periodo o uno posterior.`
                          : `Inicio de facturación: ${formatInicioFacturacionPredio(selectedPredioFactura)}.`}
                      </span>
                    )}
                  </label>
                )}
                <label className="admin-form__field">
                  Mes
                  <input
                    required
                    disabled={busy}
                    type="number"
                    min="1"
                    max="12"
                    value={form.mes}
                    onChange={(e) => {
                      setModalResult(null)
                      setForm({ ...form, mes: e.target.value })
                    }}
                  />
                </label>
                <label className="admin-form__field">
                  Año
                  <input
                    required
                    disabled={busy}
                    type="number"
                    min="2020"
                    value={form.anio}
                    onChange={(e) => {
                      setModalResult(null)
                      setForm({ ...form, anio: e.target.value })
                    }}
                  />
                </label>
              </div>
            </form>
          )}
        </AdminModal>
      )}

      {paying && (
        <AdminModal
          title={`Registrar pago individual · ${paying.codigoPredio} (${paying.mes}/${paying.anio})`}
          onClose={() => {
            if (!busy) {
              setPaying(null)
              setPayModalResult(null)
            }
          }}
          actions={
            payModalResult?.type === 'success' ? (
              <button
                className="admin-button admin-button--primary"
                onClick={() => {
                  setPaying(null)
                  setPayModalResult(null)
                }}
                type="button"
              >
                Cerrar
              </button>
            ) : (
              <>
                <button
                  className="admin-button admin-button--secondary"
                  onClick={() => {
                    setPaying(null)
                    setPayModalResult(null)
                  }}
                  type="button"
                  disabled={busy}
                >
                  Cancelar
                </button>
                <button
                  className="admin-button admin-button--primary"
                  type="submit"
                  form="pago-factura-form"
                  disabled={busy}
                >
                  {busy ? 'Registrando...' : 'Registrar pago'}
                </button>
              </>
            )
          }
        >
          {payModalResult && (
            <div
              className={`entity-feedback ${
                payModalResult.type === 'success'
                  ? 'entity-feedback--success'
                  : 'entity-feedback--error'
              }`}
              role={payModalResult.type === 'success' ? 'status' : 'alert'}
              style={{ marginBottom: '1rem' }}
            >
              {payModalResult.message}
            </div>
          )}

          <div
            style={{
              marginBottom: payModalResult?.type === 'success' ? 0 : '1.2rem',
              padding: '0.9rem',
              background: 'var(--theme-surface-soft)',
              borderRadius: 'var(--radius-small)',
              border: '1px solid var(--theme-border)',
            }}
          >
            <p style={{ margin: '0 0 0.35rem' }}>
              <strong>Propietario:</strong> {paying.nombrePropietario} (
              {paying.cedulaPropietario})
            </p>
            <p style={{ margin: '0 0 0.35rem' }}>
              <strong>Valor total factura:</strong>{' '}
              {money(paying.valorFactura)}
            </p>
            <p style={{ margin: 0 }}>
              <strong>Saldo pendiente:</strong>{' '}
              {payBalance === null
                ? 'Consultando...'
                : payBalance === 'NO_DISPONIBLE'
                  ? 'No disponible'
                  : money(payBalance)}
            </p>
          </div>

          {payModalResult?.type !== 'success' && (
            <form
              id="pago-factura-form"
              className="admin-form"
              onSubmit={handlePaySubmit}
            >
              <div className="admin-form__grid">
                <label className="admin-form__field">
                  Valor a pagar
                  <input
                    required
                    min="1"
                    type="number"
                    value={payForm.valorPagado}
                    onChange={(e) => {
                      setPayModalResult(null)
                      setPayForm({ ...payForm, valorPagado: e.target.value })
                    }}
                  />
                </label>
                <label className="admin-form__field">
                  Fecha de pago
                  <input
                    required
                    type="date"
                    value={payForm.fechaPago}
                    onChange={(e) => {
                      setPayModalResult(null)
                      setPayForm({ ...payForm, fechaPago: e.target.value })
                    }}
                  />
                </label>
                <label className="admin-form__field admin-form__field--full">
                  Método de pago
                  <select
                    value={payForm.metodoPago}
                    onChange={(e) => {
                      setPayModalResult(null)
                      setPayForm({ ...payForm, metodoPago: e.target.value })
                    }}
                  >
                    {paymentMethods.map((m) => (
                      <option key={m} value={m}>
                        {m.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-form__field admin-form__field--full">
                  Observación
                  <textarea
                    placeholder="Opcional: recibo, referencia de consignación o nota"
                    value={payForm.observacion}
                    onChange={(e) => {
                      setPayModalResult(null)
                      setPayForm({ ...payForm, observacion: e.target.value })
                    }}
                  />
                </label>
              </div>
            </form>
          )}
        </AdminModal>
      )}

      {detail && (
        <AdminModal
          title={`Factura ${detail.codigoPredio} · ${detail.mes}/${detail.anio}`}
          onClose={() => setDetail(null)}
          actions={
            <>
              <button
                className="admin-button admin-button--secondary"
                onClick={() => setDetail(null)}
                type="button"
              >
                Cerrar
              </button>
              <button
                className="admin-button admin-button--primary"
                onClick={() => handleDescargarPdf(detail)}
                disabled={!saldosDisponibles}
                type="button"
              >
                Descargar Factura PDF
              </button>
            </>
          }
        >
          <dl className="detail-grid">
            {Object.entries({
              Propietario: detail.nombrePropietario,
              Cédula: detail.cedulaPropietario,
              Predio: detail.codigoPredio,
              'Tipo de predio': detail.tipoPredio,
              Valor: money(detail.valorFactura),
              'Fecha de generación': detail.fechaGeneracion,
              Vencimiento: detail.fechaVencimiento,
              Estado: detail.estado,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </AdminModal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Eliminar factura"
          message={`Se eliminará la factura ${deleting.codigoPredio} ${deleting.mes}/${deleting.anio}.`}
          busy={busy}
          error={deleteError}
          onCancel={() => {
            setDeleting(null)
            setDeleteError('')
          }}
          onConfirm={remove}
        />
      )}

      {resultadoModal && (
        <AdminModal
          eyebrow={resultadoModal.type === 'success' ? 'Operación completada' : 'Error'}
          title={resultadoModal.title}
          onClose={() => setResultadoModal(null)}
          actions={
            <button
              className="admin-button admin-button--primary"
              type="button"
              onClick={() => setResultadoModal(null)}
            >
              Aceptar
            </button>
          }
        >
          <div
            className={`entity-feedback ${
              resultadoModal.type === 'success'
                ? 'entity-feedback--success'
                : 'entity-feedback--error'
            }`}
            role={resultadoModal.type === 'success' ? 'status' : 'alert'}
          >
            {resultadoModal.message}
          </div>
        </AdminModal>
      )}
    </section>
  )
}

export default FacturasPage