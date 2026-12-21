const PRE = 'vigilia13-', $ = id => document.getElementById(id);
const botoes = document.querySelectorAll('[data-a]');
const nomes = { porta: '🚪 Reforçar', lampada: '💡 Lâmpada', sino: '🔔 Sino', ajudar: '🤝 Ajudar' };
const custo = { porta: p => 15 * p.nivel, lampada: p => 20 * (p.luz + 1), sino: () => 25, ajudar: () => 15 };
let S, eu = 0, anfitriao = true, peer, conn, timer;

const aviso = t => $('aviso').textContent = t;
const abrir = () => { $('menu').hidden = true; $('jogo').hidden = false; };
const sortear = () => Math.floor(Math.random() * S.j.length);

function comecar(n) {
  S = { onda: 1, hp: 80 * n, max: 80 * n, alvo: 0, pos: 0, pausa: 8, recarga: 0, fim: '',
        j: Array.from({ length: n }, () => ({ moedas: 15, porta: 100, nivel: 1, luz: 0 })) };
  S.alvo = sortear();
  abrir();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  atualizar();
}

function agir(i, a) {
  const p = S.j[i], outro = S.j[1 - i];
  if (!p || S.fim) return;
  if (a === 'vela') p.moedas++;
  else if (Object.hasOwn(custo, a)) {
    const c = custo[a](p);
    if (p.moedas < c || (a === 'ajudar' && !outro) || (a === 'sino' && (S.recarga || S.pausa))) return;
    p.moedas -= c;
    if (a === 'porta') { p.nivel++; p.porta = 100 * p.nivel; }
    if (a === 'lampada') p.luz++;
    if (a === 'sino') { S.pos = 0; S.recarga = 15; S.alvo = sortear(); }
    if (a === 'ajudar') outro.porta = Math.min(100 * outro.nivel, outro.porta + 60);
  }
  atualizar();
}

function tick() {
  if (S.fim) return;
  S.j.forEach(p => p.moedas++);
  if (S.recarga) S.recarga--;
  if (S.pausa) S.pausa--;
  else {
    S.hp -= S.j.reduce((t, p) => t + p.luz * 5, 0);
    if (S.hp <= 0) proximaOnda();
    else if (S.pos < 100) S.pos = Math.min(100, S.pos + 10 + 2 * S.onda);
    else {
      const alvo = S.j[S.alvo];
      alvo.porta = Math.max(0, alvo.porta - (3 + 2 * S.onda));
      if (!alvo.porta) S.fim = '💀 O espírito entrou. Fim da vigília.';
    }
  }
  atualizar();
}

function proximaOnda() {
  if (S.onda === 5) { S.fim = '🌅 Amanheceu. Vitória!'; return; }
  S.onda++;
  S.hp = S.max = 80 * S.onda * S.j.length;
  S.pos = 0;
  S.pausa = 6;
  S.alvo = sortear();
}

function atualizar() {
  if (conn?.open) conn.send(S);
  desenhar();
}

function desenhar() {
  const p = S.j[eu], atacando = !S.pausa && S.pos >= 100 && !S.fim;
  $('info').textContent = S.fim || `Onda ${S.onda} de 5` + (S.pausa ? ` começa em ${S.pausa}s` : '');
  $('vida').value = S.hp / S.max;
  const f = $('fantasma');
  f.style.top = S.pos * 1.35 + 'px';
  f.style.left = S.j.length < 2 ? '50%' : S.alvo ? '75%' : '25%';
  f.style.opacity = S.pausa ? 0.3 : 1;
  $('portas').innerHTML = S.j.map((q, i) => {
    const classe = i !== S.alvo ? '' : atacando ? 'alvo bate' : 'alvo';
    return `<div class="${classe}">${i === eu ? 'Sua porta' : 'Parceiro'}<br>${+q.porta}/${100 * q.nivel}<br>💡 ${+q.luz}</div>`;
  }).join('');
  $('moedas').textContent = `🪙 ${p.moedas}`;
  botoes.forEach(b => {
    const a = b.dataset.a;
    if (a === 'vela') { b.disabled = !!S.fim; return; }
    const c = custo[a](p);
    b.textContent = a === 'sino' && S.recarga ? `🔔 ${S.recarga}s` : `${nomes[a]} (${c})`;
    b.disabled = !!S.fim || p.moedas < c || (a === 'sino' && (S.recarga > 0 || S.pausa > 0));
    b.hidden = a === 'ajudar' && S.j.length < 2;
  });
}

function caiu() {
  clearInterval(timer);
  $('info').textContent = 'A conexão caiu. Volte ao menu.';
  botoes.forEach(b => b.disabled = true);
}

function rede(id) {
  if (!window.Peer) { aviso('Sem internet: o duo precisa de conexão.'); return false; }
  peer?.destroy();
  conn = null;
  peer = id ? new Peer(id) : new Peer();
  peer.on('error', e => aviso(e.type === 'peer-unavailable'
    ? 'Sala não encontrada. Confira o código.' : 'Falha na conexão. Tente de novo.'));
  return true;
}

botoes.forEach(b => b.onclick = () => anfitriao ? agir(eu, b.dataset.a) : conn?.send(b.dataset.a));

$('solo').onclick = () => { peer?.destroy(); conn = null; anfitriao = true; eu = 0; comecar(1); };

$('criar').onclick = () => {
  const cod = 10000 + Math.floor(Math.random() * 90000);
  if (!rede(PRE + cod)) return;
  anfitriao = true; eu = 0;
  aviso('Criando sala…');
  peer.on('open', () => aviso(`Código: ${cod}. Passe para seu amigo e espere aqui.`));
  peer.on('connection', c => {
    if (conn) return c.on('open', () => c.close());
    conn = c;
    c.on('open', () => comecar(2));
    c.on('data', a => agir(1, a));
    c.on('close', caiu);
  });
};

$('entrar').onclick = () => {
  const cod = $('codigo').value.trim();
  if (!/^\d{5}$/.test(cod)) return aviso('Digite os 5 números do código.');
  if (!rede()) return;
  anfitriao = false; eu = 1;
  aviso('Conectando…');
  peer.on('open', () => {
    conn = peer.connect(PRE + cod, { reliable: true });
    conn.on('data', s => { S = s; abrir(); desenhar(); });
    conn.on('close', caiu);
  });
};
