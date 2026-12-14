import { useState, useEffect, useRef } from 'react'
import { supabase } from './supabaseClient'
import { WebCamera } from '@shivantra/react-web-camera'
import * as XLSX from 'xlsx'
import './App.css'

function App() {
  const [session, setSession] = useState(null)
  const [perfil, setPerfil] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [abaAtiva, setAbaAtiva] = useState('membros')
  const [membros, setMembros] = useState([])
  const [usuarios, setUsuarios] = useState([])
  const [editandoId, setEditandoId] = useState(null)
  const [fotoUrl, setFotoUrl] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [mostrarCamera, setMostrarCamera] = useState(false)
  const [logoUrl, setLogoUrl] = useState(localStorage.getItem('logoIgreja') || '')
  const cameraRef = useRef(null)
  const [novoEmail, setNovoEmail] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [novoRole, setNovoRole] = useState('assistente')

  const estadoInicial = {
    numero_cadastro: '', nome: '', filiacao: '', data_nascimento: '', natural_de: '', data_batismo: '', admitido_igreja: '', estado_civil: '', conjuge: '', rg: '', cpf: '', endereco: '', bairro: '', telefone: '', cep: '', consagrado: '', cargo: '', status: 'Ativa', foto_url: null
  }
  const [formData, setFormData] = useState(estadoInicial)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setCarregando(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (session) {
      const emailUsuario = session.user.email?.toLowerCase()
      if (emailUsuario === 'jerusalememcristooficial@gmail.com') {
        setPerfil({ role: 'admin', email: emailUsuario })
      } else {
        supabase.from('perfis').select('*').eq('id', session.user.id).single().then(({ data }) => {
          setPerfil(data || { role: 'comum', email: emailUsuario })
        })
      }
      carregarMembros()
    }
  }, [session])

  useEffect(() => {
    if (perfil?.role === 'admin') {
      carregarUsuarios()
    }
  }, [perfil, abaAtiva])

  const carregarMembros = async () => {
    const { data } = await supabase.from('membros').select('*').order('nome', { ascending: true })
    if (data) setMembros(data)
  }

  const carregarUsuarios = async () => {
    const { data } = await supabase.from('perfis').select('*').order('criado_em', { ascending: false })
    if (data) setUsuarios(data)
  }

  const fazerLogin = async (e) => {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) alert('Erro no login: ' + error.message)
  }

  const sair = async () => {
    await supabase.auth.signOut()
    setMembros([])
    setPerfil(null)
  }

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value })

  const tirarFoto = async () => {
    const file = await cameraRef.current?.capture()
    if (!file) return
    setSalvando(true)
    const fileName = `${Date.now()}.jpg`
    const { data, error } = await supabase.storage.from('fotos-membros').upload(fileName, file)
    if (error) alert('Erro ao enviar foto: ' + error.message)
    else {
      const { data: urlData } = supabase.storage.from('fotos-membros').getPublicUrl(data.path)
      setFotoUrl(urlData.publicUrl)
      setMostrarCamera(false)
    }
    setSalvando(false)
  }

  const uploadFoto = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setSalvando(true)
    const fileName = `${Date.now()}.jpg`
    const { data, error } = await supabase.storage.from('fotos-membros').upload(fileName, file)
    if (error) alert('Erro ao enviar foto: ' + error.message)
    else {
      const { data: urlData } = supabase.storage.from('fotos-membros').getPublicUrl(data.path)
      setFotoUrl(urlData.publicUrl)
      setMostrarCamera(false)
    }
    setSalvando(false)
  }

  const uploadLogo = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const fileName = `logo-${Date.now()}.png`
    const { data, error } = await supabase.storage.from('fotos-membros').upload(fileName, file)
    if (error) return alert('Erro ao enviar logo: ' + error.message)
    const { data: urlData } = supabase.storage.from('fotos-membros').getPublicUrl(data.path)
    setLogoUrl(urlData.publicUrl)
    localStorage.setItem('logoIgreja', urlData.publicUrl)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const dados = {
      ...formData,
      data_nascimento: formData.data_nascimento || null,
      data_batismo: formData.data_batismo || null,
      admitido_igreja: formData.admitido_igreja || null,
      foto_url: fotoUrl || null
    }
    const res = editandoId
      ? await supabase.from('membros').update(dados).eq('id', editandoId)
      : await supabase.from('membros').insert([dados])
    if (res.error) alert('Erro ao salvar: ' + res.error.message)
    else {
      alert(editandoId ? 'Membro atualizado!' : 'Membro cadastrado!')
      setFormData(estadoInicial)
      setFotoUrl('')
      setEditandoId(null)
      setAbaAtiva('membros')
      carregarMembros()
    }
  }

  const deletarMembro = async (id) => {
    if (perfil?.role !== 'admin') return alert('Apenas administradores podem deletar.')
    if (!window.confirm('Deletar este cadastro?')) return
    const { error } = await supabase.from('membros').delete().eq('id', id)
    if (error) alert('Erro: ' + error.message)
    else carregarMembros()
  }

  const criarUsuario = async (e) => {
    e.preventDefault()
    if (perfil?.role !== 'admin') return alert('Apenas administradores podem criar usuários.')
    const { data, error } = await supabase.functions.invoke('criar-usuario', {
      body: { email: novoEmail, senha: novaSenha, role: novoRole }
    })
    if (error) alert('Erro: ' + error.message)
    else if (data?.error) alert('Erro: ' + data.error)
    else {
      alert('Usuário criado!')
      setNovoEmail(''); setNovaSenha(''); setNovoRole('assistente')
      carregarUsuarios()
    }
  }

  const alterarRole = async (id, novoRole) => {
    if (perfil?.role !== 'admin') return alert('Sem permissão.')
    await supabase.from('perfis').update({ role: novoRole }).eq('id', id)
    carregarUsuarios()
  }

  const editarMembro = (m) => {
    setFormData({
      numero_cadastro: m.numero_cadastro || '', nome: m.nome || '', filiacao: m.filiacao || '',
      data_nascimento: m.data_nascimento || '', natural_de: m.natural_de || '', data_batismo: m.data_batismo || '',
      admitido_igreja: m.admitido_igreja || '', estado_civil: m.estado_civil || '', conjuge: m.conjuge || '',
      rg: m.rg || '', cpf: m.cpf || '', endereco: m.endereco || '', bairro: m.bairro || '',
      telefone: m.telefone || '', cep: m.cep || '', consagrado: m.consagrado || '', cargo: m.cargo || '',
      status: m.status || 'Ativa'
    })
    setFotoUrl(m.foto_url || '')
    setEditandoId(m.id)
    setAbaAtiva('cadastro')
  }

  const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
  const acharNaLinha = (linha, colInicio, qtd = 1) => {
    if (!linha) return ''
    const vals = []
    for (let c = colInicio; c < linha.length && vals.length < qtd; c++) {
      if (linha[c] !== undefined && linha[c] !== '') vals.push(String(linha[c]).trim())
    }
    return vals.join(' / ')
  }
  const converterDataExcel = (valor) => {
    if (!valor) return null
    if (typeof valor === 'number') {
      const data = XLSX.SSF.parse_date_code(valor)
      if (data) return `${data.y}-${String(data.m).padStart(2,'0')}-${String(data.d).padStart(2,'0')}`
    }
    const str = String(valor).trim().toUpperCase()
    const m = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
    if (m) return `${m[3]}-${m[2]}-${m[1]}`
    const m2 = str.match(/^(\d{2})\/(\d{2})\/(\d{2})$/)
    if (m2) return `20${m2[3]}-${m2[2]}-${m2[1]}`
    const meses = { JAN:'01', FEV:'02', MAR:'03', ABR:'04', MAI:'05', JUN:'06', JUL:'07', AGO:'08', SET:'09', OUT:'10', NOV:'11', DEZ:'12' }
    const m3 = str.match(/([A-Z]{3})\/(\d{2,4})/)
    if (m3 && meses[m3[1]]) {
      const ano = m3[2].length === 2 ? `20${m3[2]}` : m3[2]
      return `${ano}-${meses[m3[1]]}-01`
    }
    return null
  }

  const importarExcel = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = async (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'binary' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const grade = XLSX.utils.sheet_to_json(ws, { header: 1 })
        const lista = []
        for (let r = 0; r < grade.length; r++) {
          const linha = grade[r]
          if (!linha) continue
          const colNome = linha.findIndex(cel => normalizar(cel) === 'NOME')
          if (colNome !== -1) {
            const nomeValor = acharNaLinha(linha, colNome + 1, 1)
            if (!nomeValor) continue
            const acharCampo = (rotulos, qtd = 1) => {
              const limite = Math.min(grade.length, r + 15)
              for (let rr = r; rr < limite; rr++) {
                const l = grade[rr]
                if (!l) continue
                for (const rot of rotulos) {
                  const alvo = normalizar(rot)
                  const c = l.findIndex(cel => normalizar(cel) === alvo)
                  if (c !== -1) return acharNaLinha(l, c + 1, qtd)
                }
              }
              return ''
            }
            lista.push({
              nome: nomeValor,
              filiacao: acharCampo(['Filiação', 'Filiacao'], 2) || null,
              data_nascimento: converterDataExcel(acharCampo(['Data de Nascimento'])),
              natural_de: acharCampo(['Natural de'], 2) || null,
              data_batismo: converterDataExcel(acharCampo(['Data de Batismo'])),
              admitido_igreja: converterDataExcel(acharCampo(['Admitido na Igreja'])),
              estado_civil: acharCampo(['Estado Civil']) || null,
              conjuge: acharCampo(['Cônjuge', 'Conjuge']) || null,
              rg: acharCampo(['RG']) || null,
              cpf: acharCampo(['CPF']) || null,
              endereco: acharCampo(['Endereço', 'Endereco']) || null,
              bairro: acharCampo(['Bairro']) || null,
              telefone: acharCampo(['Telefone']) || null,
              cep: acharCampo(['CEP']) || null,
              consagrado: acharCampo(['CONSAGRADO']) || null,
              cargo: acharCampo(['CARGO']) || null,
              status: 'Ativa', foto_url: null
            })
          }
        }
        if (lista.length === 0) return alert('Nenhuma ficha encontrada.')

        // Agora verifica duplicados e faz upsert lógico
        const { data: atuais } = await supabase.from('membros').select('id, nome')
        const mapaNomes = new Map()
        atuais?.forEach(m => mapaNomes.set(normalizar(m.nome), m.id))

        let inseridos = 0
        let atualizados = 0

        for (const item of lista) {
          const chave = normalizar(item.nome)
          const idExistente = mapaNomes.get(chave)
          if (idExistente) {
            // Atualiza somente campos que vieram preenchidos (não sobrescreve foto ou dados já existentes)
            const dadosAtualizar = {}
            Object.keys(item).forEach(k => {
              if (item[k] !== null && item[k] !== '' && item[k] !== undefined) {
                dadosAtualizar[k] = item[k]
              }
            })
            await supabase.from('membros').update(dadosAtualizar).eq('id', idExistente)
            atualizados++
          } else {
            await supabase.from('membros').insert([item])
            inseridos++
          }
        }

        alert(`Importação concluída! ${inseridos} novos membros e ${atualizados} atualizados.`)
        carregarMembros()
        setAbaAtiva('membros')
      } catch (err) { alert('Erro: ' + err.message) }
    }
    reader.readAsBinaryString(file)
  }

  const exportarExcel = async () => {
    const { data } = await supabase.from('membros').select('*').order('nome')
    if (!data?.length) return alert('Nada para exportar.')
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Membros')
    XLSX.writeFile(wb, 'membros.xlsx')
  }

  if (carregando) return <div className="login-screen"><div className="login-card"><h2>Carregando...</h2></div></div>

  if (!session) {
    return (
      <div className="login-screen">
        <video className="video-bg" autoPlay loop muted playsInline>
          <source src="/fundo.mp4" type="video/mp4" />
          Seu navegador não suporta vídeo em HTML5.
        </video>
        <div className="video-overlay"></div>

        <div className="login-card">
          {logoUrl && <img src={logoUrl} alt="Logo" className="login-logo" />}
          <h1>Cadastro de Membro</h1>
          <p className="subtitle">Acesse o painel administrativo da igreja</p>
          <form onSubmit={fazerLogin}>
            <div className="input-field">
              <label>E-mail</label>
              <input type="email" placeholder="seu@email.com" value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <div className="input-field">
              <label>Senha</label>
              <input type="password" placeholder="••••••••" value={senha} onChange={e => setSenha(e.target.value)} required />
            </div>
            <button type="submit" className="btn-primary">Entrar no Sistema</button>
          </form>
        </div>
      </div>
    )
  }

  // Estatísticas para o painel
  const totalMembros = membros.length
  const totalAtivos = membros.filter(m => m.status !== 'Afastada').length
  const totalAfastados = membros.filter(m => m.status === 'Afastada').length
  const totalObreiros = membros.filter(m => m.cargo && m.cargo.trim() !== '').length

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          {logoUrl ? <img src={logoUrl} alt="Logo" /> : <div style={{fontSize: 26}}>⛪</div>}
          <h2>Cadastro de<br/>Membros</h2>
        </div>
        <nav className="nav-menu">
          <button className={`nav-item ${abaAtiva === 'membros' ? 'active' : ''}`} onClick={() => setAbaAtiva('membros')}>👥 Membros</button>
          <button className={`nav-item ${abaAtiva === 'obreiros' ? 'active' : ''}`} onClick={() => setAbaAtiva('obreiros')}>🎖️ Obreiros</button>
          <button className={`nav-item ${abaAtiva === 'afastados' ? 'active' : ''}`} onClick={() => setAbaAtiva('afastados')}>⏸️ Afastados</button>
          <button className={`nav-item ${abaAtiva === 'cadastro' ? 'active' : ''}`} onClick={() => { setAbaAtiva('cadastro'); setEditandoId(null); setFormData(estadoInicial); setFotoUrl('') }}>➕ Novo Cadastro</button>
          {perfil?.role === 'admin' && (
            <button className={`nav-item ${abaAtiva === 'usuarios' ? 'active' : ''}`} onClick={() => setAbaAtiva('usuarios')}>🔐 Usuários</button>
          )}
        </nav>
        <div className="sidebar-footer">
          <input type="file" accept="image/*" onChange={uploadLogo} style={{ display: 'none' }} id="logoInput" />
          <label htmlFor="logoInput" style={{ cursor: 'pointer', display: 'block', marginBottom: 10, color: '#cbd5e1', fontSize: 12 }}>🖼️ Alterar Logo</label>
          <div className="user-email">👤 {session.user.email}</div>
          <div style={{ marginBottom: 8, fontSize: 11, color: '#60a5fa', fontWeight: 600 }}>Nível: {perfil?.role?.toUpperCase() || '...'}</div>
          <button onClick={sair} className="btn-logout">Sair</button>
        </div>
      </aside>

      <main className="main-content">
        {['membros', 'obreiros', 'afastados'].includes(abaAtiva) && (
          <div>
            {/* PAINEL DE ESTATÍSTICAS */}
            <div className="stats-grid">
              <div className="stat-card total">
                <span className="stat-label">Total de Cadastros</span>
                <strong className="stat-value">{totalMembros}</strong>
              </div>
              <div className="stat-card ativos">
                <span className="stat-label">Membros Ativos</span>
                <strong className="stat-value">{totalAtivos}</strong>
              </div>
              <div className="stat-card afastados">
                <span className="stat-label">Afastados</span>
                <strong className="stat-value">{totalAfastados}</strong>
              </div>
              <div className="stat-card obreiros">
                <span className="stat-label">Obreiros (com Cargo)</span>
                <strong className="stat-value">{totalObreiros}</strong>
              </div>
            </div>

            <div className="page-header">
              <h1>
                {abaAtiva === 'membros' && 'Todos os Membros'}
                {abaAtiva === 'obreiros' && 'Obreiros'}
                {abaAtiva === 'afastados' && 'Afastados'}
              </h1>
              <button onClick={exportarExcel} style={{ width: 'auto', padding: '10px 16px', background: '#16a34a', color: 'white', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>📥 Exportar Excel</button>
            </div>

            {abaAtiva === 'membros' && (
              <div className="upload-box">
                <label style={{ fontWeight: 600, display: 'block', marginBottom: 6, color: '#334155' }}>📂 Importar Planilha Excel (Atualiza sem duplicar)</label>
                <input type="file" accept=".xlsx, .xls" onChange={importarExcel} style={{ background: '#f8fafc', padding: 6 }} />
              </div>
            )}

            <div className="members-grid">
              {membros.filter(m => abaAtiva === 'obreiros' ? (m.cargo && m.cargo.trim() !== '') : abaAtiva === 'afastados' ? m.status === 'Afastada' : true).map(m => (
                <div key={m.id} className="member-card">
                  <div className="member-info">
                    {m.foto_url ? <img src={m.foto_url} alt={m.nome} className="member-photo" /> : <div className="member-photo">S/F</div>}
                    <div>
                      <div className="member-name">{m.nome}</div>
                      <div className="member-meta">
                        <span className={`badge ${m.status === 'Afastada' ? 'badge-afastada' : 'badge-ativa'}`}>{m.status}</span>
                        <span>Cargo: {m.cargo || '-'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="member-actions">
                    <button onClick={() => editarMembro(m)} className="btn-action btn-edit">✏️ Editar / Foto</button>
                    {perfil?.role === 'admin' && (
                      <button onClick={() => deletarMembro(m.id)} className="btn-action btn-delete">🗑️</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {abaAtiva === 'usuarios' && perfil?.role === 'admin' && (
          <div className="card-panel">
            <h2 style={{ marginBottom: 15 }}>Gerenciar Usuários</h2>
            <form onSubmit={criarUsuario} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 25 }}>
              <input type="email" placeholder="E-mail" value={novoEmail} onChange={e => setNovoEmail(e.target.value)} required style={{ flex: 1 }} />
              <input type="password" placeholder="Senha" value={novaSenha} onChange={e => setNovaSenha(e.target.value)} required style={{ flex: 1 }} />
              <select value={novoRole} onChange={e => setNovoRole(e.target.value)} style={{ width: 150 }}>
                <option value="comum">Comum</option>
                <option value="assistente">Assistente</option>
                <option value="admin">Administrador</option>
              </select>
              <button type="submit" className="btn-primary" style={{ width: 'auto', padding: '10px 20px', marginTop: 0 }}>Criar</button>
            </form>
            <div style={{ display: 'grid', gap: 10 }}>
              {usuarios.map(u => (
                <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  <strong>{u.email}</strong>
                  <select value={u.role} onChange={e => alterarRole(u.id, e.target.value)} style={{ width: 150 }}>
                    <option value="admin">Administrador</option>
                    <option value="assistente">Assistente</option>
                    <option value="comum">Comum</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {abaAtiva === 'cadastro' && (
          <div className="card-panel">
            <h2 style={{ marginBottom: 20 }}>{editandoId ? 'Editar Membro' : 'Novo Cadastro'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="header-form">
                <div className="campo-numero">
                  <label>Nº:</label>
                  <input type="text" name="numero_cadastro" value={formData.numero_cadastro} onChange={handleChange} />
                </div>
                <div className="foto-container">
                  {fotoUrl ? <img src={fotoUrl} alt="Foto" className="foto-preview" /> : <div className="foto-placeholder">Sem Foto</div>}
                  <div className="camera-wrapper">
                    {!mostrarCamera ? (
                      <>
                        <button type="button" onClick={() => setMostrarCamera(true)}>📷 Abrir Câmera</button>
                        <input
                          type="file"
                          accept="image/*"
                          id="uploadFotoInput"
                          style={{ display: 'none' }}
                          onChange={uploadFoto}
                        />
                        <label htmlFor="uploadFotoInput" className="btn-upload-foto">
                          📤 Enviar Foto
                        </label>
                      </>
                    ) : (
                      <>
                        <WebCamera ref={cameraRef} captureMode="front" />
                        <button type="button" onClick={tirarFoto} disabled={salvando}>
                          {salvando ? 'Enviando...' : 'Capturar Foto'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div className="form-grid">
                <div className="row-full"><label>Nome</label><input type="text" name="nome" value={formData.nome} onChange={handleChange} required /></div>
                <div className="row-full"><label>Filiação</label><input type="text" name="filiacao" value={formData.filiacao} onChange={handleChange} /></div>
                <div className="row-half">
                  <div className="input-group"><label>Nascimento</label><input type="date" name="data_nascimento" value={formData.data_nascimento} onChange={handleChange} /></div>
                  <div className="input-group"><label>Natural de</label><input type="text" name="natural_de" value={formData.natural_de} onChange={handleChange} /></div>
                </div>
                <div className="row-half">
                  <div className="input-group"><label>Batismo</label><input type="date" name="data_batismo" value={formData.data_batismo} onChange={handleChange} /></div>
                  <div className="input-group"><label>Admitido</label><input type="date" name="admitido_igreja" value={formData.admitido_igreja} onChange={handleChange} /></div>
                </div>
                <div className="row-half">
                  <div className="input-group"><label>Estado Civil</label><input type="text" name="estado_civil" value={formData.estado_civil} onChange={handleChange} /></div>
                  <div className="input-group"><label>Cônjuge</label><input type="text" name="conjuge" value={formData.conjuge} onChange={handleChange} /></div>
                </div>
                <div className="row-half">
                  <div className="input-group"><label>RG</label><input type="text" name="rg" value={formData.rg} onChange={handleChange} /></div>
                  <div className="input-group"><label>CPF</label><input type="text" name="cpf" value={formData.cpf} onChange={handleChange} /></div>
                </div>
                <div className="row-half">
                  <div className="input-group"><label>Endereço</label><input type="text" name="endereco" value={formData.endereco} onChange={handleChange} /></div>
                  <div className="input-group"><label>Bairro</label><input type="text" name="bairro" value={formData.bairro} onChange={handleChange} /></div>
                </div>
                <div className="row-half">
                  <div className="input-group"><label>Telefone</label><input type="text" name="telefone" value={formData.telefone} onChange={handleChange} /></div>
                  <div className="input-group"><label>CEP</label><input type="text" name="cep" value={formData.cep} onChange={handleChange} /></div>
                </div>
                <div className="row-half">
                  <div className="input-group"><label>Consagrado</label><input type="text" name="consagrado" value={formData.consagrado} onChange={handleChange} /></div>
                  <div className="input-group"><label>Cargo</label><input type="text" name="cargo" value={formData.cargo} onChange={handleChange} /></div>
                </div>
                <div className="row-full"><label>Status</label>
                  <select name="status" value={formData.status} onChange={handleChange}>
                    <option value="Ativa">Ativa</option>
                    <option value="Afastada">Afastada</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="btn-salvar">{editandoId ? '💾 Atualizar' : '💾 Salvar'}</button>
            </form>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
