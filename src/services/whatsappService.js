import api from './api.js'

export const listarCobrosWhatsapp = async () => (await api.get('/whatsapp/cobros')).data
export const enviarCobroWhatsapp = async (cedula, modo) => (await api.post('/whatsapp/cobros', { cedula, modo })).data
