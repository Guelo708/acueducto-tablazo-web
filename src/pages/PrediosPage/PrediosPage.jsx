import { useEffect, useMemo, useState } from 'react'
import AdminModal from '../../components/AdminModal/AdminModal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog/ConfirmDialog.jsx'
import GenerarFacturasRangoModal from '../../components/GenerarFacturasRangoModal/GenerarFacturasRangoModal.jsx'
import { listarUsuarios } from '../../services/usuarioService.js'
import { listarSectores } from '../../services/sectorService.js'
import { listarTiposPredio } from '../../services/tipoPredioService.js'
import {
  actualizarPredio,
  eliminarPredio,
  listarPredios,
  registrarPredio,
} from '../../services/predioService.js'
import { listarTarifas } from '../../services/tarifaService.js'
import { fechaHoyColombia } from '../../utils/fechaUtils.js'
import {
  extraerPeriodoDesdeFechaIso,
  formatInicioFacturacionPredio,
  obtenerRangoDesdeInicio,
} from '../../utils/facturacionMasivaUtils.js'
import '../../components/EntityManager/EntityManager.css'
import './PrediosPage.css'

const empty = {
  codigoPredio: '',
  propietarioId: '',
  sectorId: '',
  tipoPredioId: '',
  nombrePredio: '',
  vereda: '',
  corregimiento: '',
  municipio: '',
  observaciones: '',
  fechaInicioFacturacion: '',
}

function PrediosPage() {
  const [items, setItems] = useState([])
  const [users, setUsers] = useState([])
  const [sectors, setSectors] = useState([])
  const [types, setTypes] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [editing, setEditing] = useState(null)
  const [detail, setDetail] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [facturacionInicial, setFacturacionInicial] = useState(null)
  const [form, setForm] = useState(empty)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true

    async function initialLoad() {
      try {
        const [p, u, s, t] = await Promise.all([
          listarPredios(),
          listarUsuarios(),
          listarSectores(),
          listarTiposPredio(),
        ])
        if (active) {
          setItems(Array.isArray(p) ? p : [])
          setUsers(Array.isArray(u) ? u : [])
          setSectors(Array.isArray(s) ? s : [])
          setTypes(Array.isArray(t) ? t : [])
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

  const filtered = useMemo(
    () =>
      items.filter((x) =>
        `${x.codigoPredio} ${x.nombrePredio} ${x.propietario?.nombreCompleto} ${x.sector?.nombre}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [items, search],
  )

  function open(item = null) {
    setError('')
    setFeedback('')
    setEditing(item || {})
    setForm(
      item
        ? {
            codigoPredio: item.codigoPredio ?? '',
            propietarioId: item.propietario?.id ?? '',
            sectorId: item.sector?.id ?? '',
            tipoPredioId: item.tipoPredio?.id ?? '',
            nombrePredio: item.nombrePredio ?? '',
            vereda: item.vereda ?? '',
            corregimiento: item.corregimiento ?? '',
            municipio: item.municipio ?? '',
            observaciones: item.observaciones ?? '',
            fechaInicioFacturacion:
              extraerPeriodoDesdeFechaIso(item.fechaInicioFacturacion)
                ?.fechaIso ?? '',
          }
        : empty,
    )
  }

  function closeEditor() {
    if (busy) return
    setEditing(null)
    setError('')
  }

  // El predio ya quedó creado: un fallo aquí no debe parecer un error al guardarlo.
  async function ofrecerFacturacionInicial(predio) {
    const rango = obtenerRangoDesdeInicio(predio, fechaHoyColombia())
    if (!rango) {
      setFeedback(
        `Predio guardado correctamente. Empezará a facturarse en ${formatInicioFacturacionPredio(predio)}.`,
      )
      return
    }
    try {
      const tarifas = await listarTarifas()
      setFacturacionInicial({
        predio,
        rango,
        tarifas: Array.isArray(tarifas) ? tarifas : [],
      })
    } catch {
      setFeedback(
        'Predio guardado correctamente. No se pudieron cargar las tarifas para facturarlo ahora: puedes hacerlo en Facturas, con "Generar por rango".',
      )
    }
  }

  async function submit(e) {
    e.preventDefault()
    try {
      setBusy(true)
      setError('')
      const payload = {
        ...form,
        propietarioId: Number(form.propietarioId),
        sectorId: Number(form.sectorId),
        tipoPredioId: Number(form.tipoPredioId),
        fechaInicioFacturacion: form.fechaInicioFacturacion || null,
      }
      const saved = editing.id
        ? await actualizarPredio(editing.id, payload)
        : await registrarPredio(payload)
      setItems((c) =>
        editing.id
          ? c.map((x) => (x.id === editing.id ? saved : x))
          : [...c, saved],
      )
      setEditing(null)
      setFeedback('Predio guardado correctamente.')
      if (!editing.id) await ofrecerFacturacionInicial(saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    try {
      setBusy(true)
      await eliminarPredio(deleting.id)
      setItems((c) => c.filter((x) => x.id !== deleting.id))
      setDeleting(null)
      setFeedback('Predio eliminado correctamente.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const field = (name, value) =>
    setForm((c) => ({ ...c, [name]: value }))

  return (
    <section className="entity-page">
      <header className="entity-hero">
        <div>
          <span className="entity-hero__eyebrow">Gestión administrativa</span>
          <h1>Predios</h1>
          <p>Administra propietarios, clasificación y ubicación de los predios.</p>
        </div>
        <button
          className="admin-button admin-button--primary"
          onClick={() => open()}
          type="button"
        >
          Nuevo predio
        </button>
      </header>

      {feedback && (
        <div className="entity-feedback entity-feedback--success">
          {feedback}
        </div>
      )}
      {error && !editing && !deleting && (
        <div className="entity-feedback entity-feedback--error">{error}</div>
      )}

      <div className="entity-toolbar">
        <label className="entity-toolbar__field">
          Buscar
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Código, nombre, propietario o sector"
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
                  <th>Código</th>
                  <th>Predio</th>
                  <th>Propietario</th>
                  <th>Sector</th>
                  <th>Tipo</th>
                  <th>Inicio facturación</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <strong>{x.codigoPredio}</strong>
                    </td>
                    <td>{x.nombrePredio}</td>
                    <td>{x.propietario?.nombreCompleto}</td>
                    <td>{x.sector?.nombre}</td>
                    <td>{x.tipoPredio?.nombre}</td>
                    <td>
                      {x.fechaInicioFacturacion ? (
                        <span title={x.fechaInicioFacturacion}>
                          {formatInicioFacturacionPredio(x, { corto: true })}
                        </span>
                      ) : (
                        <span className="predios-date-muted">
                          {formatInicioFacturacionPredio(x, { corto: true })}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="entity-actions predios-actions">
                        <button type="button" onClick={() => setDetail(x)}>
                          Ver
                        </button>
                        <button type="button" onClick={() => open(x)}>
                          Editar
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
                ))}
              </tbody>
            </table>
            {!filtered.length && (
              <div className="entity-state">No hay predios.</div>
            )}
          </div>
        )}
      </div>

      {editing && (
        <AdminModal
          wide
          title={editing.id ? 'Editar predio' : 'Nuevo predio'}
          onClose={closeEditor}
          actions={
            <>
              <button
                className="admin-button admin-button--secondary"
                onClick={closeEditor}
                type="button"
                disabled={busy}
              >
                Cancelar
              </button>
              <button
                className="admin-button admin-button--primary"
                type="submit"
                form="predio-form"
                disabled={busy}
              >
                {busy ? 'Guardando...' : 'Guardar'}
              </button>
            </>
          }
        >
          {error && (
            <div
              className="entity-feedback entity-feedback--error"
              role="alert"
              style={{ marginBottom: '1rem' }}
            >
              {error}
            </div>
          )}
          <form id="predio-form" className="admin-form" onSubmit={submit}>
            <div className="admin-form__grid">
              <label className="admin-form__field">
                Código
                <input
                  required
                  value={form.codigoPredio}
                  onChange={(e) => field('codigoPredio', e.target.value)}
                />
              </label>
              <label className="admin-form__field">
                Nombre
                <input
                  required
                  value={form.nombrePredio}
                  onChange={(e) => field('nombrePredio', e.target.value)}
                />
              </label>
              <label className="admin-form__field">
                Propietario
                <select
                  required
                  value={form.propietarioId}
                  onChange={(e) => field('propietarioId', e.target.value)}
                >
                  <option value="">Selecciona</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.cedula} · {u.nombreCompleto}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-form__field">
                Sector
                <select
                  required
                  value={form.sectorId}
                  onChange={(e) => field('sectorId', e.target.value)}
                >
                  <option value="">Selecciona</option>
                  {sectors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-form__field">
                Tipo de predio
                <select
                  required
                  value={form.tipoPredioId}
                  onChange={(e) => field('tipoPredioId', e.target.value)}
                >
                  <option value="">Selecciona</option>
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-form__field">
                Vereda
                <input
                  value={form.vereda}
                  onChange={(e) => field('vereda', e.target.value)}
                />
              </label>
              <label className="admin-form__field">
                Corregimiento
                <input
                  value={form.corregimiento}
                  onChange={(e) => field('corregimiento', e.target.value)}
                />
              </label>
              <label className="admin-form__field">
                Municipio
                <input
                  value={form.municipio}
                  onChange={(e) => field('municipio', e.target.value)}
                />
              </label>
              <label className="admin-form__field admin-form__field--full">
                Fecha de inicio de facturación
                <input
                  name="fechaInicioFacturacion"
                  type="date"
                  className="predios-date-input"
                  required={Boolean(
                    editing.id && editing.fechaInicioFacturacion,
                  )}
                  aria-describedby="predio-inicio-facturacion-help"
                  value={form.fechaInicioFacturacion}
                  onChange={(e) =>
                    field('fechaInicioFacturacion', e.target.value)
                  }
                />
                <span
                  id="predio-inicio-facturacion-help"
                  className="predios-hint"
                >
                  {editing.id
                    ? editing.fechaInicioFacturacion
                      ? 'Se aplicará desde el primer día del mes seleccionado.'
                      : 'Opcional. Si se deja vacía, la facturación usa la fecha de creación del predio.'
                    : 'Opcional. Se tomará el primer día del mes seleccionado; si la dejas vacía, iniciará en el mes actual.'}
                </span>
              </label>
              <label className="admin-form__field admin-form__field--full">
                Observaciones
                <textarea
                  value={form.observaciones}
                  onChange={(e) => field('observaciones', e.target.value)}
                />
              </label>
            </div>
          </form>
        </AdminModal>
      )}

      {facturacionInicial && (
        <GenerarFacturasRangoModal
          predioInicial={facturacionInicial.predio}
          rangoInicial={facturacionInicial.rango}
          tarifas={facturacionInicial.tarifas}
          onClose={() => setFacturacionInicial(null)}
        />
      )}

      {detail && (
        <AdminModal
          title="Detalle del predio"
          onClose={() => setDetail(null)}
        >
          <dl className="detail-grid">
            {[
              ['Código', detail.codigoPredio],
              ['Nombre', detail.nombrePredio],
              ['Propietario', detail.propietario?.nombreCompleto],
              ['Cédula', detail.propietario?.cedula],
              ['Sector', detail.sector?.nombre],
              ['Tipo', detail.tipoPredio?.nombre],
              ['Vereda', detail.vereda],
              ['Corregimiento', detail.corregimiento],
              ['Municipio', detail.municipio],
              [
                'Inicio de facturación',
                formatInicioFacturacionPredio(detail, { incluirIso: true }),
              ],
              ['Observaciones', detail.observaciones],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v || 'No registrado'}</dd>
              </div>
            ))}
          </dl>
        </AdminModal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Eliminar predio"
          message={`Se eliminará ${deleting.codigoPredio}.`}
          busy={busy}
          error={error}
          onCancel={() => {
            setDeleting(null)
            setError('')
          }}
          onConfirm={remove}
        />
      )}
    </section>
  )
}

export default PrediosPage
