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
import { fechaHoyColombia } from '../../utils/fechaUtils.js'
import {
  abrirWhatsAppCobroConsolidado,
  agruparCarteraPorSuscriptor,
  moneyFormat,
} from '../../utils/whatsappCobroUtils.js'
import '../../components/EntityManager/EntityManager.css'
import { obtenerUrlPublica } from '../../utils/portalUrl.js'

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

function obtenerClaveGrupoConsolidado(pago) {
  const obs = String(pago?.observacion || '').trim()
  if (!obs.startsWith('Pago consolidado (')) return null
  return `${pago.cedulaPropietario || ''}|${pago.fechaPago || ''}|${pago.metodoPago || ''}|${obs}`
}

function PagosPage() {
  const [items, setItems] = useState([])
  const [allBills, setAllBills] = useState([])
  const [bills, setBills] = useState([])
  const [usuariosMap, setUsuariosMap] = useState({})
  const [prediosMap, setPrediosMap] = useState({})
  const [search, setSearch] = useState('')
  const [soloConsolidados, setSoloConsolidados] = useState(false)
  const [modal, setModal] = useState(false)
  const [consolidadoOpen, setConsolidadoOpen] = useState(false)
  const [ultimoConsolidado, setUltimoConsolidado] = useState(null)
  const [detail, setDetail] = useState(null)
  const [reciboModalState, setReciboModalState] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [balance, setBalance] = useState(null)
  const [form, setForm] = useState({
    facturaId: '',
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

  const gruposConsolidadosMap = useMemo(() => {
    const mapa = {}
    items.forEach((p) => {
      const clave = obtenerClaveGrupoConsolidado(p)
      if (!clave) return
      if (!mapa[clave]) {
        mapa[clave] = {
          pagos: [],
          total: 0,
          reciboUnicoId: null,
        }
      }
      mapa[clave].pagos.push(p)
      mapa[clave].total += Number(p.valorPagado || 0)
    })
    Object.values(mapa).forEach((grupo) => {
      grupo.pagos.sort((a, b) => Number(a.id || 0) - Number(b.id || 0))
      grupo.reciboUnicoId = grupo.pagos[0]?.id || null
    })
    return mapa
  }, [items])

  const shown = useMemo(
    () =>
      items.filter((x) => {
        if (soloConsolidados) {
          const clave = obtenerClaveGrupoConsolidado(x)
          const grupo = clave ? gruposConsolidadosMap[clave] : null
          if (!grupo || grupo.pagos.length < 2) return false
        }
        return `${x.cedulaPropietario} ${x.nombrePropietario} ${x.codigoPredio} ${x.observacion || ''}`
          .toLowerCase()
          .includes(search.toLowerCase())
      }),
    [items, search, soloConsolidados, gruposConsolidadosMap],
  )

  function abrirComprobanteConsolidado(pagosLista, celular = '') {
    if (!Array.isArray(pagosLista) || pagosLista.length === 0) return
    const principal = pagosLista[0]
    const suscriptor = usuariosMap[String(principal.cedulaPropietario || '')]
    setReciboModalState({
      pago: {
        ...principal,
        celular: celular || suscriptor?.celular || '',
      },
      pagosConsolidados: pagosLista,
    })
  }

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
      setReciboModalState({
        pago: {
          ...saved,
          celular: suscriptor?.celular || '',
        },
        pagosConsolidados: null,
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
      abrirComprobanteConsolidado(
        resultado.pagosGenerados,
        grupo?.celularRaw || '',
      )
    }

    await cargarDatos(false)
  }

  function handleEnviarResumenConsolidadoWhatsApp() {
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
                onClick={() =>
                  abrirComprobanteConsolidado(
                    ultimoConsolidado.resultado.pagosGenerados,
                    ultimoConsolidado.grupo?.celularRaw || '',
                  )
                }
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

      <div className="entity-toolbar" style={{ flexWrap: 'wrap' }}>
        <label className="entity-toolbar__field" style={{ flex: '1 1 280px' }}>
          Buscar
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cédula, propietario, predio o referencia"
          />
        </label>

        <label className="entity-toolbar__field" style={{ maxWidth: '280px' }}>
          Vista de pagos
          <select
            value={soloConsolidados ? 'CONSOLIDADOS' : 'TODOS'}
            onChange={(e) => setSoloConsolidados(e.target.value === 'CONSOLIDADOS')}
          >
            <option value="TODOS">Todos los pagos</option>
            <option value="CONSOLIDADOS">Solo consignaciones de varias facturas</option>
          </select>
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
                  const claveGrupo = obtenerClaveGrupoConsolidado(x)
                  const grupoConsolidado = claveGrupo
                    ? gruposConsolidadosMap[claveGrupo]
                    : null
                  const tieneGrupoMultiple =
                    grupoConsolidado && grupoConsolidado.pagos.length > 1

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
                      <td>
                        <strong>{money(x.valorPagado)}</strong>
                        {tieneGrupoMultiple && (
                          <div
                            style={{
                              fontSize: '0.75rem',
                              color: '#0f766e',
                              fontWeight: 700,
                            }}
                          >
                            Recibo único #{String(grupoConsolidado.reciboUnicoId).padStart(5, '0')} · Total: {money(grupoConsolidado.total)}
                          </div>
                        )}
                      </td>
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
                          {tieneGrupoMultiple && (
                            <button
                              type="button"
                              onClick={() =>
                                abrirComprobanteConsolidado(
                                  grupoConsolidado.pagos,
                                  suscriptor?.celular || '',
                                )
                              }
                              style={{
                                backgroundColor: '#0f766e',
                                color: '#ffffff',
                                borderColor: '#0f766e',
                              }}
                              title={`Ver comprobante único consolidado por ${money(grupoConsolidado.total)} (${grupoConsolidado.pagos.length} facturas)`}
                            >
                              {`Recibo #${String(grupoConsolidado.reciboUnicoId).padStart(5, '0')} (${money(grupoConsolidado.total)})`}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setReciboModalState({
                                pago: {
                                  ...x,
                                  celular: suscriptor?.celular || '',
                                },
                                pagosConsolidados: null,
                              })
                            }
                            style={{
                              backgroundColor: '#0033A0',
                              color: '#ffffff',
                              borderColor: '#0033A0',
                            }}
                            title="Ver e imprimir recibo individual de esta factura"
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

      {reciboModalState && (
        <ReciboModal
          pago={reciboModalState.pago}
          pagosConsolidados={reciboModalState.pagosConsolidados}
          onClose={() => setReciboModalState(null)}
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