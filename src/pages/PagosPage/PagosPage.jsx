import { useEffect, useMemo, useState } from 'react'
import AdminModal from '../../components/AdminModal/AdminModal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog.jsx'
import PagoConsolidadoModal from '../../components/PagoConsolidadoModal/PagoConsolidadoModal.jsx'
import ReciboModal from '../../components/ReciboModal/ReciboModal.jsx'
import { listarFacturas } from '../../services/facturaService.js'
import { listarPredios } from '../../services/predioService.js'
import { listarUsuarios } from '../../services/usuarioService.js'
import {
  eliminarPago,
  listarPagos,
  registrarPago,
  saldoFactura,
} from '../../services/pagoService.js'
import {
  abrirWhatsAppCobroConsolidado,
  agruparCarteraPorSuscriptor,
  formatPeriodo,
  moneyFormat,
} from '../../utils/whatsappCobroUtils.js'
import '../../components/EntityManager/EntityManager.css'

const methods = [
  'EFECTIVO',
  'TRANSFERENCIA',
  'NEQUI',
  'TARJETA_DEBITO',
  'TARJETA_CREDITO',
  'DAVIPLATA',
  'RECAUDO_CONVENIO',
]

const money = moneyFormat

function PagosPage() {
  const [items, setItems] = useState([])
  const [allBills, setAllBills] = useState([])
  const [bills, setBills] = useState([])
  const [usuariosMap, setUsuariosMap] = useState({})
  const [prediosMap, setPrediosMap] = useState({})
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(false)
  const [consolidadoOpen, setConsolidadoOpen] = useState(false)
  const [ultimoConsolidado, setUltimoConsolidado] = useState(null)
  const [recibosConsolidadoOpen, setRecibosConsolidadoOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  const [reciboActivo, setReciboActivo] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [balance, setBalance] = useState(null)
  const [form, setForm] = useState({
    facturaId: '',
    valorPagado: '',
    fechaPago: new Date().toISOString().slice(0, 10),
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
      const [pagos, facturas, listaPredios, listaUsuarios] = await Promise.all([
        listarPagos(),
        listarFacturas(),
        listarPredios().catch(() => []),
        listarUsuarios().catch(() => []),
      ])
      const fArr = Array.isArray(facturas) ? facturas : []
      setItems(Array.isArray(pagos) ? pagos : [])
      setAllBills(fArr)
      setBills(fArr.filter((x) => x.estado !== 'PAGADA'))
      hidratarCatalogos(listaPredios, listaUsuarios)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function initialLoad() {
      try {
        const [pagos, facturas, listaPredios, listaUsuarios] =
          await Promise.all([
            listarPagos(),
            listarFacturas(),
            listarPredios().catch(() => []),
            listarUsuarios().catch(() => []),
          ])
        if (active) {
          const fArr = Array.isArray(facturas) ? facturas : []
          setItems(Array.isArray(pagos) ? pagos : [])
          setAllBills(fArr)
          setBills(fArr.filter((x) => x.estado !== 'PAGADA'))
          hidratarCatalogos(listaPredios, listaUsuarios)
        }
      } catch (e) {
        if (active) {
          setError(e.message)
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

  const carteraAgrupada = useMemo(
    () =>
      agruparCarteraPorSuscriptor({
        facturas: allBills,
        usuariosMap,
        prediosMap,
        pagos: items,
      }),
    [allBills, usuariosMap, prediosMap, items],
  )

  const shown = useMemo(
    () =>
      items.filter((x) =>
        `${x.cedulaPropietario} ${x.nombrePropietario} ${x.codigoPredio}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [items, search],
  )

  async function submit(e) {
    e.preventDefault()
    try {
      setBusy(true)
      const saved = await registrarPago({
        ...form,
        facturaId: Number(form.facturaId),
        valorPagado: Number(form.valorPagado),
        observacion: form.observacion || null,
      })
      const suscriptor = usuariosMap[String(saved.cedulaPropietario || '')]
      setItems((c) => [...c, saved])
      setModal(false)
      setFeedback('Pago registrado correctamente. Comprobante QR generado.')
      setReciboActivo({
        ...saved,
        celular: suscriptor?.celular || '',
      })
      await cargarDatos(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleConsolidadoExitoso({ resultado, grupo }) {
    setConsolidadoOpen(false)
    setUltimoConsolidado({ resultado, grupo })
    setRecibosConsolidadoOpen(true)

    setFeedback(
      `Consignación de ${money(resultado.valorTotalConsignado)} aplicada a ${resultado.nombrePropietario}: ${resultado.facturasSaldadasCount} factura(s) saldadas` +
        (resultado.facturasAbonadasParcialCount > 0
          ? ` y ${resultado.facturasAbonadasParcialCount} abono(s) parcial(es). `
          : '. ') +
        `Saldo restante: ${money(resultado.deudaTotalRestante)}.`,
    )

    await cargarDatos(false)
  }

  function handleEnviarResumenConsolidadoWhatsApp() {
    if (!ultimoConsolidado) return
    const { grupo, resultado } = ultimoConsolidado
    const urlPortal = `${window.location.origin}/consulta`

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
  }

  async function showDetail(x) {
    setDetail(x)
    try {
      const data = await saldoFactura(x.facturaId)
      setBalance(data)
    } catch {
      setBalance(null)
    }
  }

  async function remove() {
    try {
      setBusy(true)
      await eliminarPago(deleting.id)
      setItems((c) => c.filter((x) => x.id !== deleting.id))
      setDeleting(null)
      setFeedback('Pago eliminado y estado de factura actualizado.')
      await cargarDatos(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="entity-page">
      <header className="entity-hero">
        <div>
          <span className="entity-hero__eyebrow">Gestión administrativa</span>
          <h1>Pagos</h1>
          <p>
            Registra el pago de una factura o paga varias facturas en una sola consignación, emitiendo recibos con código QR.
          </p>
        </div>
        <div className="entity-actions">
          <button
            className="admin-button admin-button--primary"
            onClick={() => setModal(true)}
            type="button"
          >
            Registrar pago
          </button>
          <button
            className="admin-button admin-button--secondary"
            onClick={() => setConsolidadoOpen(true)}
            type="button"
            title="Pagar varias facturas pendientes de un suscriptor en una sola consignación"
          >
            Pagar varias facturas en una sola consignación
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
                onClick={() => setRecibosConsolidadoOpen(true)}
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
                {`Ver recibos QR (${ultimoConsolidado.resultado.pagosGenerados?.length || 0})`}
              </button>
              <button
                type="button"
                onClick={handleEnviarResumenConsolidadoWhatsApp}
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

      <div className="entity-toolbar">
        <label className="entity-toolbar__field">
          Buscar
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cédula, propietario o predio"
          />
        </label>
      </div>

      <div className="entity-panel">
        {loading ? (
          <div className="entity-state">Consultando...</div>
        ) : (
          <div className="entity-table-wrap">
            <table className="entity-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Propietario</th>
                  <th>Predio</th>
                  <th>Periodo</th>
                  <th>Pago</th>
                  <th>Método</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => {
                  const suscriptor = usuariosMap[String(x.cedulaPropietario || '')]
                  return (
                    <tr key={x.id}>
                      <td>{x.fechaPago}</td>
                      <td>
                        {x.nombrePropietario}
                        <br />
                        <small>{x.cedulaPropietario}</small>
                      </td>
                      <td>{x.codigoPredio}</td>
                      <td>
                        {x.mesFactura}/{x.anioFactura}
                      </td>
                      <td>{money(x.valorPagado)}</td>
                      <td>{x.metodoPago?.replaceAll('_', ' ')}</td>
                      <td>
                        <span
                          className={`status-badge status-badge--${x.estadoFactura}`}
                        >
                          {x.estadoFactura}
                        </span>
                      </td>
                      <td>
                        <div className="entity-actions">
                          <button
                            type="button"
                            onClick={() =>
                              setReciboActivo({
                                ...x,
                                celular: suscriptor?.celular || '',
                              })
                            }
                            style={{
                              backgroundColor: '#0033A0',
                              color: '#ffffff',
                              borderColor: '#0033A0',
                            }}
                            title="Ver e imprimir recibo oficial con código QR"
                          >
                            Recibo QR
                          </button>
                          <button
                            type="button"
                            onClick={() => showDetail(x)}
                          >
                            Ver
                          </button>
                          <button
                            className="danger"
                            type="button"
                            onClick={() => setDeleting(x)}
                          >
                            Eliminar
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

      <PagoConsolidadoModal
        isOpen={consolidadoOpen}
        carteraAgrupada={carteraAgrupada}
        onClose={() => setConsolidadoOpen(false)}
        onSuccess={handleConsolidadoExitoso}
      />

      {recibosConsolidadoOpen && ultimoConsolidado && (
        <AdminModal
          title={`Recibos generados · ${ultimoConsolidado.resultado.nombrePropietario}`}
          onClose={() => setRecibosConsolidadoOpen(false)}
          actions={
            <>
              <button
                className="admin-button admin-button--secondary"
                onClick={() => setRecibosConsolidadoOpen(false)}
                type="button"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={handleEnviarResumenConsolidadoWhatsApp}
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
                Enviar resumen por WhatsApp
              </button>
            </>
          }
        >
          <div className="entity-table-wrap">
            <table className="entity-table">
              <thead>
                <tr>
                  <th>Recibo</th>
                  <th>Predio</th>
                  <th>Periodo</th>
                  <th>Abonado</th>
                  <th>Estado factura</th>
                  <th>Comprobante</th>
                </tr>
              </thead>
              <tbody>
                {(ultimoConsolidado.resultado.pagosGenerados || []).map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>#{String(p.id).padStart(5, '0')}</strong>
                    </td>
                    <td>{p.codigoPredio}</td>
                    <td>{formatPeriodo(p.mesFactura, p.anioFactura)}</td>
                    <td>{money(p.valorPagado)}</td>
                    <td>
                      <span
                        className={`status-badge status-badge--${p.estadoFactura}`}
                      >
                        {p.estadoFactura}
                      </span>
                    </td>
                    <td>
                      <div className="entity-actions">
                        <button
                          type="button"
                          onClick={() =>
                            setReciboActivo({
                              ...p,
                              celular: ultimoConsolidado.grupo?.celularRaw || '',
                            })
                          }
                          style={{
                            backgroundColor: '#0033A0',
                            color: '#ffffff',
                            borderColor: '#0033A0',
                          }}
                        >
                          Recibo QR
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
          title="Registrar pago o abono individual"
          onClose={() => setModal(false)}
          actions={
            <>
              <button
                className="admin-button admin-button--secondary"
                onClick={() => setModal(false)}
                type="button"
              >
                Cancelar
              </button>
              <button
                className="admin-button admin-button--primary"
                type="submit"
                form="pago-form"
                disabled={busy}
              >
                Registrar
              </button>
            </>
          }
        >
          <form id="pago-form" className="admin-form" onSubmit={submit}>
            <div className="admin-form__grid">
              <label className="admin-form__field admin-form__field--full">
                Factura
                <select
                  required
                  value={form.facturaId}
                  onChange={(e) =>
                    setForm({ ...form, facturaId: e.target.value })
                  }
                >
                  <option value="">Selecciona una factura por pagar</option>
                  {bills.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.codigoPredio} · {x.nombrePropietario} · {x.mes}/
                      {x.anio} · {money(x.valorFactura)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-form__field">
                Valor pagado
                <input
                  required
                  min="1"
                  type="number"
                  value={form.valorPagado}
                  onChange={(e) =>
                    setForm({ ...form, valorPagado: e.target.value })
                  }
                />
              </label>
              <label className="admin-form__field">
                Fecha
                <input
                  required
                  type="date"
                  value={form.fechaPago}
                  onChange={(e) =>
                    setForm({ ...form, fechaPago: e.target.value })
                  }
                />
              </label>
              <label className="admin-form__field">
                Método
                <select
                  value={form.metodoPago}
                  onChange={(e) =>
                    setForm({ ...form, metodoPago: e.target.value })
                  }
                >
                  {methods.map((x) => (
                    <option key={x} value={x}>
                      {x.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-form__field admin-form__field--full">
                Observación
                <textarea
                  value={form.observacion}
                  onChange={(e) =>
                    setForm({ ...form, observacion: e.target.value })
                  }
                />
              </label>
            </div>
          </form>
        </AdminModal>
      )}

      {detail && (
        <AdminModal
          title={`Pago #${detail.id}`}
          onClose={() => {
            setDetail(null)
            setBalance(null)
          }}
        >
          <dl className="detail-grid">
            {Object.entries({
              Propietario: detail.nombrePropietario,
              Cédula: detail.cedulaPropietario,
              Predio: detail.codigoPredio,
              Factura: money(detail.valorFactura),
              Pago: money(detail.valorPagado),
              Saldo:
                balance === null ? 'Consultando...' : money(balance),
              Fecha: detail.fechaPago,
              Método: detail.metodoPago?.replaceAll('_', ' '),
              Estado: detail.estadoFactura,
              'Sello Digital': detail.codigoVerificacion || 'N/A',
              Observación: detail.observacion || 'Sin observación',
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </AdminModal>
      )}

      {reciboActivo && (
        <ReciboModal
          pago={reciboActivo}
          onClose={() => setReciboActivo(null)}
        />
      )}

      {deleting && (
        <ConfirmDialog
          title="Eliminar pago"
          message={`Se eliminará el pago de ${money(deleting.valorPagado)} y el backend recalculará el estado de la factura.`}
          busy={busy}
          error={error}
          onCancel={() => setDeleting(null)}
          onConfirm={remove}
        />
      )}
    </section>
  )
}

export default PagosPage