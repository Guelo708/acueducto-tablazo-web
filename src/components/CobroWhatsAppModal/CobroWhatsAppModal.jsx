import { useEffect, useMemo, useRef, useState } from 'react'
import AdminModal from '../AdminModal/AdminModal.jsx'
import {
  enviarCobroWhatsapp,
  listarCobrosWhatsapp,
} from '../../services/whatsappService.js'
import {
  enviarLote,
  filtrarCobros,
  resumirLote,
  seleccionarCobros,
} from '../../utils/cobroAutomatico.js'
import { moneyFormat, normalizarTelefonoColombia } from '../../utils/whatsappCobroUtils.js'
import './CobroWhatsAppModal.css'

const ETIQUETAS = {
  ENVIANDO: ['Enviando...', 'info'],
  SIMULADO: ['Simulado', 'info'],
  ENVIADO: ['Enviado', 'ok'],
  ENTREGADO: ['Entregado', 'ok'],
  LEIDO: ['Leído', 'ok'],
  SIN_CONFIRMAR: ['Sin confirmar', 'aviso'],
  FALLIDO: ['Falló', 'error'],
  ERROR: ['Error', 'error'],
}

const mensajes = (n) => `${n} ${n === 1 ? 'mensaje' : 'mensajes'}`

function Estado({ estado, detalle, fecha }) {
  const [texto, tipo] = ETIQUETAS[estado] || [estado, 'info']
  return (
    <>
      <span className={`cobro-wa__estado cobro-wa__estado--${tipo}`}>{texto}</span>
      {fecha && (
        <div className="cobro-wa__nota">
          {new Date(fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })}
        </div>
      )}
      {detalle && <div className="cobro-wa__nota">{detalle}</div>}
    </>
  )
}

function CobroWhatsAppModal({ onClose }) {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [incluirSinVencer, setIncluirSinVencer] = useState(false)
  const [excluidos, setExcluidos] = useState(() => new Set())
  const [vistaCedula, setVistaCedula] = useState('')
  const [confirmado, setConfirmado] = useState(false)
  const [resultados, setResultados] = useState({})
  const [enviando, setEnviando] = useState(false)
  const [final, setFinal] = useState(null)
  const detenerRef = useRef(false)

  useEffect(() => {
    let activo = true
    listarCobrosWhatsapp()
      .then((respuesta) => activo && setDatos(respuesta))
      .catch((err) => activo && setError(err.message))
    return () => {
      activo = false
      detenerRef.current = true
    }
  }, [])

  const visibles = useMemo(
    () => filtrarCobros(datos?.cobros, incluirSinVencer),
    [datos, incluirSinVencer],
  )
  const seleccionados = useMemo(
    () => seleccionarCobros(visibles, excluidos),
    [visibles, excluidos],
  )
  const vista =
    visibles.find((c) => c.cedula === vistaCedula) || seleccionados[0] || visibles[0]
  const esReal = datos?.modo === 'REAL'
  const incompleto = datos?.modo === 'INCOMPLETO'
  const bloqueado = enviando || Boolean(final)
  const resumen = resumirLote(resultados)
  const total = seleccionados.reduce((acc, c) => acc + Number(c.saldo), 0)

  function alternar(cedula) {
    setConfirmado(false)
    setExcluidos((previos) => {
      const siguientes = new Set(previos)
      if (!siguientes.delete(cedula)) siguientes.add(cedula)
      return siguientes
    })
  }

  async function enviar() {
    if (bloqueado || seleccionados.length === 0 || (esReal && !confirmado)) return
    detenerRef.current = false
    setEnviando(true)
    const resultado = await enviarLote({
      cobros: seleccionados,
      enviar: (cedula) => enviarCobroWhatsapp(cedula, datos.modo),
      alCambiar: setResultados,
      debeDetenerse: () => detenerRef.current,
    })
    setFinal(resultado)
    setEnviando(false)
  }

  let acciones = (
    <button className="admin-button admin-button--secondary" type="button" onClick={onClose}>
      Cerrar
    </button>
  )
  if (enviando) {
    acciones = (
      <button
        className="admin-button admin-button--danger"
        type="button"
        onClick={() => {
          detenerRef.current = true
        }}
      >
        Detener después del actual
      </button>
    )
  } else if (datos && !incompleto && !final) {
    acciones = (
      <>
        {acciones}
        <button
          className="admin-button admin-button--primary"
          type="button"
          disabled={seleccionados.length === 0 || (esReal && !confirmado)}
          onClick={enviar}
        >
          {esReal
            ? `Enviar ${mensajes(seleccionados.length)}`
            : `Simular ${mensajes(seleccionados.length)}`}
        </button>
      </>
    )
  }

  return (
    <AdminModal
      wide
      eyebrow="Cartera · WhatsApp"
      title="Cobrar a todos por WhatsApp"
      onClose={() => !enviando && onClose()}
      actions={acciones}
    >
      <div className="cobro-wa">
        {error && (
          <div className="entity-feedback entity-feedback--error" role="alert">{error}</div>
        )}
        {!datos && !error && <div className="entity-state">Consultando saldos...</div>}

        {datos && (
          <>
            <div className={`cobro-wa__modo cobro-wa__modo--${datos.modo.toLowerCase()}`}>
              {esReal && (
                <><strong>Envío real.</strong> Los mensajes llegarán a los suscriptores.</>
              )}
              {datos.modo === 'PRUEBA' && (
                <><strong>Modo de prueba.</strong> Puedes recorrer todo el proceso: no se envía ningún mensaje.</>
              )}
              {incompleto && (
                <><strong>Falta configurar WhatsApp en el servidor:</strong> {datos.configuracionFaltante.join(', ')}.</>
              )}
            </div>

            <div className="cobro-wa__barra">
              <label>
                <input
                  type="checkbox"
                  checked={incluirSinVencer}
                  disabled={bloqueado}
                  onChange={(e) => {
                    setIncluirSinVencer(e.target.checked)
                    setConfirmado(false)
                  }}
                />
                Incluir a quienes solo tienen facturas que aún no vencen
              </label>
              <span>
                <strong>{seleccionados.length}</strong> de {visibles.length} por cobrar ·{' '}
                <strong>{moneyFormat(total)}</strong>
              </span>
            </div>

            {final && (
              <div
                className={`entity-feedback ${
                  final.motivoDetencion || resumen.fallidos || resumen.sinConfirmar
                    ? 'entity-feedback--error'
                    : 'entity-feedback--success'
                }`}
                role="status"
              >
                {esReal
                  ? `${resumen.enviados} enviado(s), ${resumen.fallidos} con error y ${resumen.sinConfirmar} sin confirmar.`
                  : `Prueba terminada: ${resumen.simulados} simulado(s) y ${resumen.fallidos} con error. No se envió ningún mensaje.`}
                {final.motivoDetencion && ` El envío se detuvo: ${final.motivoDetencion}`}
              </div>
            )}

            {visibles.length === 0 ? (
              <div className="entity-state">No hay suscriptores por cobrar con este filtro.</div>
            ) : (
              <div className="cobro-wa__tabla">
                <table className="entity-table">
                  <thead>
                    <tr>
                      <th>Enviar</th>
                      <th>Suscriptor</th>
                      <th>Saldo</th>
                      <th>Vencido</th>
                      <th>Estado</th>
                      <th>Mensaje</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((c) => {
                      const resultado = resultados[c.cedula]
                      return (
                        <tr key={c.cedula}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Enviar a ${c.nombre}`}
                              checked={!c.motivoNoEnviable && !excluidos.has(c.cedula)}
                              disabled={Boolean(c.motivoNoEnviable) || bloqueado}
                              onChange={() => alternar(c.cedula)}
                            />
                          </td>
                          <td>
                            <strong>{c.nombre}</strong>
                            <div className="cobro-wa__nota">
                              {c.telefono
                                ? normalizarTelefonoColombia(c.telefono).display
                                : 'Sin celular'}
                            </div>
                          </td>
                          <td>
                            {moneyFormat(c.saldo)}
                            <div className="cobro-wa__nota">
                              {c.cantidadFacturas === 1 ? '1 factura' : `${c.cantidadFacturas} facturas`}
                            </div>
                          </td>
                          <td>{moneyFormat(c.saldoVencido)}</td>
                          <td>
                            {resultado ? (
                              <Estado {...resultado} />
                            ) : (
                              <>
                                {c.ultimoEstado && (
                                  <Estado
                                    estado={c.ultimoEstado}
                                    detalle={c.ultimoDetalle}
                                    fecha={c.ultimoEnvio}
                                  />
                                )}
                                {c.motivoNoEnviable && (
                                  <div className="cobro-wa__nota">{c.motivoNoEnviable}</div>
                                )}
                                {!c.ultimoEstado && !c.motivoNoEnviable && 'Listo para enviar'}
                              </>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="cobro-wa__ver"
                              aria-pressed={vista?.cedula === c.cedula}
                              onClick={() => setVistaCedula(c.cedula)}
                            >
                              Ver
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {vista && (
              <section className="cobro-wa__vista" aria-live="polite">
                <strong>Mensaje para {vista.nombre}</strong>
                <p>{vista.mensaje}</p>
              </section>
            )}

            {esReal && !bloqueado && seleccionados.length > 0 && (
              <label className="cobro-wa__confirmar">
                <input
                  type="checkbox"
                  checked={confirmado}
                  onChange={(e) => setConfirmado(e.target.checked)}
                />
                Revisé la lista y estas personas autorizaron recibir mensajes del acueducto.
              </label>
            )}
          </>
        )}
      </div>
    </AdminModal>
  )
}

export default CobroWhatsAppModal
