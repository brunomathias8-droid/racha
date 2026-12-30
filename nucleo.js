/**
 * nucleo.js — regras do placar, iguais no app e no servidor.
 * Fonte única: este arquivo. O servidor usa uma cópia idêntica em servidor/Nucleo.gs (rode build.sh depois de mudar).
 * Escrito em JavaScript simples (sem módulos) para rodar no navegador e no Apps Script.
 */
var N_PONTOS = {
  treino: 50,      // treino de musculação concluído
  pr: 10,          // recorde pessoal (até 3 por treino)
  esporte: 35,     // corrida ou outro esporte
  refeicao: 5,     // refeição dentro do plano (até 5 por dia)
  macros: 25,      // dia dentro dos macros
  habito: 5,       // cada hábito cumprido (só se N_HABITOS_CONTAM)
  perfeito: 15     // bônus de dia perfeito de hábitos (só se N_HABITOS_CONTAM)
};

/* Hábitos não somam pontos para o time: são difíceis de conferir. Continuam valendo para a sequência, o XP e o HAB do card.
   true traz de volta a pontuação (e, no modo competitivo, a escolha do grupo de quais hábitos contam com foto). */
var N_HABITOS_CONTAM = false;

/* Regras só de treino: valem para lances a partir deste dia (uma segunda-feira). Antes dele, tudo segue pela tabela antiga.
   A foto ou o print do treino é obrigatório e o gol custa N_GOL_POR_INTEGRANTE por pessoa do time. O ciclo também recomeça neste dia (rodada 1).
   Todo treino vale o mesmo; dieta e recorde pessoal não pontuam; conta 1 treino por dia (musculação, corrida ou esporte);
   quem treina em N_META_SEMANA dias da rodada ganha o bônus de semana perfeita. */
var N_SO_TREINO_DESDE = '2027-01-04';
var N_PTS_TREINO = 30, N_META_SEMANA = 6, N_BONUS_SEMANA = 50;
function N_soTreino(dia) { return String(dia) >= N_SO_TREINO_DESDE; }
function N_ptsEsporte(dia) { return N_soTreino(dia) ? N_PTS_TREINO : N_PONTOS.esporte; }
function N_ptsMusc(dia) { return N_soTreino(dia) ? N_PTS_TREINO : N_PONTOS.treino; }
function N_ehTreino(e) { return e.kind === 'treino' || e.kind === 'esporte' || e.kind === 'corrida'; }

/* Tetos de cada tipo de lance. */
var N_LIMITES = { pr: 3, refeicoesDia: 5, habitos: 10 };

/* Hábitos que vêm com o app. Outros hábitos criados pela pessoa usam a regra "outros". */
var N_HABITOS_PADRAO = ['agua', 'creat', 'leit', 'fio', 'tela', 'sono'];

function N_regras(r) {
  r = r || {};
  var hab = r.hab || {};
  return { photo: !!r.photo, hab: hab };
}

/* O treino deste dia precisa de foto ou print para pontuar? */
function N_exigeFoto(regras, dia) { return N_soTreino(dia) || N_regras(regras).photo; }
/* Pontos por gol na rodada do dia. A partir de N_SO_TREINO_DESDE, o gol custa N_GOL_POR_INTEGRANTE por pessoa do time
   (2 pessoas: 200; 3: 300): quanto mais gente, mais caro o gol, para o placar continuar com cara de futebol. */
var N_GOL_POR_INTEGRANTE = 100;
function N_gol(regras, dia, integrantes) {
  if (N_soTreino(dia)) return N_GOL_POR_INTEGRANTE * Math.max(1, Math.floor(Number(integrantes) || 1));
  return N_regras(regras).photo ? 80 : 100;
}
/* Início do ciclo que vale hoje: o da planilha, até as regras novas começarem um ciclo novo. */
function N_inicioCiclo(inicio, hoje) { return N_soTreino(hoje) && String(inicio) < N_SO_TREINO_DESDE ? N_SO_TREINO_DESDE : inicio; }

/* O hábito conta no placar do modo competitivo? */
function N_habConta(regras, id) {
  if (!N_HABITOS_CONTAM) return false;
  var h = N_regras(regras).hab;
  if (Object.prototype.hasOwnProperty.call(h, id)) return !!h[id];
  return !!h.outros;
}

/**
 * Pontos efetivos de um lance, com a memória de cálculo.
 * nomes: função opcional que devolve o nome de um hábito pelo id (para o texto das linhas).
 * Devolve { lines: [[texto, pontos, nota]], total, noev }.
 */
function N_calc(e, regras, nomes) {
  var comp = N_exigeFoto(regras, e.day), nm = nomes || function (x) { return x; };
  if (e.var === 'anulado') return { lines: [['Anulado pelo VAR', 0, 'O grupo votou para anular']], total: 0 };
  if (e.kind === 'semana') return { lines: [['Semana perfeita', N_BONUS_SEMANA, N_META_SEMANA + ' dias com treino na rodada']], total: N_BONUS_SEMANA };
  if (N_soTreino(e.day) && (e.kind === 'refeicao' || e.kind === 'macros')) return { lines: [['Dieta não conta no placar', 0, '']], total: 0 };
  if (e.kind === 'habitos' && !N_HABITOS_CONTAM) return { lines: [['Hábitos não contam no placar', 0, '']], total: 0 };
  if (e.kind === 'habitos') {
    var ids = N_habsLance(e.habs), hp = e.hp || [], ok = [], off = [], lines = [];
    ids.forEach(function (id) { if (!comp || (N_habConta(regras, id) && hp.indexOf(id) >= 0)) ok.push(id); else off.push(id); });
    if (ok.length) lines.push(['Hábito cumprido × ' + ok.length, ok.length * N_PONTOS.habito, comp ? ok.map(nm).join(', ') : '']);
    if (e.perfect) lines.push(['Bônus de dia perfeito', !comp || !off.length ? N_PONTOS.perfeito : 0, comp && off.length ? 'Só vale com todos os hábitos contando' : '']);
    if (comp && off.length) lines.push(['Não conta no placar: ' + off.map(nm).join(', '), 0, 'Fora da regra do grupo ou sem foto']);
    return { lines: lines, total: lines.reduce(function (a, l) { return a + l[1]; }, 0) };
  }
  if (e.rep) return { lines: [['Já havia um treino neste dia', 0, 'Conta 1 treino por dia']], total: 0 };
  var base = (N_soTreino(e.day) && N_ehTreino(e) ? N_oficial(e) : e.calc && e.calc.length ? e.calc : [['Lance', Number(e.pts) || 0]]).map(function (l) { return [l[0], Number(l[1]) || 0, l[2] || '']; });
  if (comp && !e.ev) return { lines: base.map(function (l) { return [l[0], 0, '']; }).concat([['Sem foto ou print: não conta no placar', 0, '']]), total: 0, noev: true };
  return { lines: base, total: base.reduce(function (a, l) { return a + l[1]; }, 0) };
}
function N_pts(e, regras) { return N_calc(e, regras).total; }

/* Lista de hábitos de um lance: sem repetição, só texto, no máximo N_LIMITES.habitos. */
function N_habsLance(l) {
  var v = [];
  (Array.isArray(l) ? l : []).forEach(function (x) { x = String(x).slice(0, 40); if (x && v.indexOf(x) < 0 && v.length < N_LIMITES.habitos) v.push(x); });
  return v;
}

/**
 * Pontos oficiais de um lance, pelo tipo. O servidor grava isto e ignora os pontos que o aparelho manda.
 * Devolve a memória de cálculo ([[texto, pontos]]); tipo desconhecido não pontua.
 */
function N_oficial(e) {
  var P = N_PONTOS;
  if (N_soTreino(e.day)) {
    if (e.kind === 'treino') return [['Treino de musculação', N_PTS_TREINO]];
    if (N_ehTreino(e)) return [['Corrida ou outro esporte', N_PTS_TREINO]];
    if (e.kind !== 'habitos') return [];
  }
  switch (e.kind) {
    case 'treino':
      var pr = Math.max(0, Math.min(N_LIMITES.pr, Math.floor(Number(e.prs) || 0)));
      return [['Treino de musculação concluído', P.treino]].concat(pr ? [['Recorde pessoal × ' + pr, pr * P.pr]] : []);
    case 'esporte': case 'corrida': return [['Corrida ou outro esporte', P.esporte]];
    case 'refeicao': return [['Refeição dentro do plano × 1', P.refeicao]];
    case 'macros': return [['Dia dentro dos macros', P.macros]];
    case 'habitos':
      if (!N_HABITOS_CONTAM) return [];
      var n = N_habsLance(e.habs).length;
      return n ? [['Hábito cumprido × ' + n, n * P.habito]].concat(e.perfect ? [['Bônus de dia perfeito', P.perfeito]] : []) : [];
  }
  return [];
}

/* ---------- datas (sempre texto AAAA-MM-DD, no fuso do grupo) ---------- */
function N_dataObj(iso) { var p = String(iso).slice(0, 10).split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12); }
function N_iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function N_somaDias(iso, n) { var d = N_dataObj(iso); d.setDate(d.getDate() + n); return N_iso(d); }
function N_diasEntre(a, b) { return Math.round((N_dataObj(b) - N_dataObj(a)) / 864e5); }
/* Segunda-feira da semana do dia (a rodada vai de segunda a domingo). */
function N_segunda(iso) { var d = N_dataObj(iso), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return N_iso(d); }
function N_rodada(iso, inicio) { return Math.floor(N_diasEntre(N_segunda(inicio || iso), N_segunda(iso)) / 7) + 1; }

/**
 * Lances prontos para somar: marca com rep o segundo treino do dia em diante e acrescenta o bônus de semana perfeita.
 * O bônus é calculado aqui, não gravado: se o VAR anular um treino e a pessoa ficar abaixo da meta, ele some sozinho.
 */
function N_lances(eventos, regras) {
  var vistos = {}, dias = {}, out = [];
  eventos.filter(function (e) { return !e.excluido && e.kind !== 'semana'; }).map(function (e, i) { return { e: e, i: i, k: e.day + ' ' + (e.t || '') }; })
    .sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i; })
    .forEach(function (x) {
      var e = x.e;
      if (!N_soTreino(e.day) || !N_ehTreino(e) || N_pts(e, regras) <= 0) { out.push(e); return; }
      var tipo = e.who + '|' + e.day; // 1 treino por dia, de qualquer tipo: todos valem o mesmo
      if (vistos[tipo]) { var c = {}; Object.keys(e).forEach(function (k) { c[k] = e[k]; }); c.rep = true; out.push(c); return; }
      vistos[tipo] = true; out.push(e);
      var seg = N_segunda(e.day), sem = e.who + '|' + seg, d = dias[sem] = dias[sem] || {};
      if (d[e.day]) return;
      d[e.day] = true;
      if (Object.keys(d).length === N_META_SEMANA) out.push({ id: 'semana-' + e.who + '-' + seg, kind: 'semana', who: e.who, team: e.team, day: e.day, t: e.t, txt: 'fechou a semana perfeita' });
    });
  return out;
}
/* Dias da rodada em que a pessoa tem treino valendo. */
function N_diasTreino(eventos, regras, who) {
  var d = {};
  eventos.forEach(function (e) { if (e.who === who && !e.excluido && N_ehTreino(e) && N_pts(e, regras) > 0) d[e.day] = true; });
  return Object.keys(d).length;
}

/* Gol extra: a partir de N_SO_TREINO_DESDE, o time em que todos os integrantes fecham a semana perfeita na rodada ganha 1 gol a mais. */
function N_golExtra(perfeitos, integrantes, segunda) { return N_soTreino(segunda) && integrantes > 0 && perfeitos >= integrantes ? 1 : 0; }

/* Placar de uma rodada. eventos: lista com { day, team, ...lance }. tam: { A: pessoas no time A, B: pessoas no time B }. */
function N_placar(eventos, regras, segunda, tam) {
  var fim = N_somaDias(segunda, 6), pts = { A: 0, B: 0 }, perf = { A: {}, B: {} };
  N_lances(eventos.filter(function (e) { return !e.excluido && e.day >= segunda && e.day <= fim; }), regras).forEach(function (e) {
    if (e.team !== 'A' && e.team !== 'B') return;
    pts[e.team] += N_pts(e, regras);
    if (e.kind === 'semana') perf[e.team][e.who] = true;
  });
  var gA = N_gol(regras, segunda, tam && tam.A), gB = N_gol(regras, segunda, tam && tam.B);
  var xA = N_golExtra(Object.keys(perf.A).length, tam && tam.A, segunda), xB = N_golExtra(Object.keys(perf.B).length, tam && tam.B, segunda);
  return { pts: pts, A: Math.floor(pts.A / gA) + xA, B: Math.floor(pts.B / gB) + xB, gol: gA, golA: gA, golB: gB, extraA: xA, extraB: xB };
}

/* ---------- Campeonato individual (a disputa principal) e temporada do Clássico ---------- */
/* 12 semanas, de segunda 04/01/2027 a domingo 28/03/2027. */
var N_CAMP_INICIO = N_SO_TREINO_DESDE, N_CAMP_SEMANAS = 12;
function N_campFim() { return N_somaDias(N_CAMP_INICIO, N_CAMP_SEMANAS * 7 - 1); }
/* Lances do campeonato até o dia "ate" (inclusive), já com o limite de 1 treino por dia e o bônus de semana perfeita. */
function N_lancesCamp(eventos, regras, ate) {
  var fim = ate && ate < N_campFim() ? ate : N_campFim();
  return N_lances(eventos.filter(function (e) { return !e.excluido && e.day >= N_CAMP_INICIO && e.day <= fim; }), regras);
}
/**
 * Classificação individual. Ordem: pontos; empate → mais semanas perfeitas → mais dias com treino →
 * maior sequência de semanas perfeitas → quem chegou primeiro à pontuação (último lance que pontuou mais cedo).
 */
function N_campeonato(eventos, regras, ids, ate) {
  var t = {};
  ids.forEach(function (id) { t[id] = { id: id, pts: 0, perfeitas: 0, dias: 0, maiorSeq: 0, chegou: '', _d: {}, _p: {} }; });
  N_lancesCamp(eventos, regras, ate).forEach(function (e) {
    var x = t[e.who], p; if (!x) return;
    p = N_pts(e, regras); if (p <= 0) return;
    x.pts += p;
    var k = e.day + ' ' + (e.t || ''); if (k > x.chegou) x.chegou = k;
    if (e.kind === 'semana') x._p[N_segunda(e.day)] = true; else if (N_ehTreino(e)) x._d[e.day] = true;
  });
  var lista = Object.keys(t).map(function (id) {
    var x = t[id], seq = 0;
    x.dias = Object.keys(x._d).length; x.perfeitas = Object.keys(x._p).length;
    for (var s = N_CAMP_INICIO, n = 0; n < N_CAMP_SEMANAS; s = N_somaDias(s, 7), n++) { seq = x._p[s] ? seq + 1 : 0; if (seq > x.maiorSeq) x.maiorSeq = seq; }
    delete x._d; delete x._p; return x;
  });
  return lista.sort(function (a, b) {
    return b.pts - a.pts || b.perfeitas - a.perfeitas || b.dias - a.dias || b.maiorSeq - a.maiorSeq ||
      (a.chegou && b.chegou ? (a.chegou < b.chegou ? -1 : a.chegou > b.chegou ? 1 : 0) : 0);
  });
}
/**
 * Temporada do Clássico: só rodadas fechadas até "ate". Ordem: vitórias; empate → saldo de gols → gols feitos → semanas perfeitas do time.
 * tam: { A, B } pessoas em cada time (preço do gol).
 */
function N_classicoTemporada(eventos, regras, tam, ate) {
  var r = { A: { time: 'A', v: 0, e: 0, d: 0, gols: 0, contra: 0, perfeitas: 0 }, B: { time: 'B', v: 0, e: 0, d: 0, gols: 0, contra: 0, perfeitas: 0 } }, rodadas = [];
  for (var s = N_CAMP_INICIO, n = 0; n < N_CAMP_SEMANAS && N_somaDias(s, 6) < ate; s = N_somaDias(s, 7), n++) {
    var p = N_placar(eventos, regras, s, tam);
    rodadas.push({ segunda: s, A: p.A, B: p.B });
    r.A.gols += p.A; r.A.contra += p.B; r.B.gols += p.B; r.B.contra += p.A;
    if (p.A > p.B) { r.A.v++; r.B.d++; } else if (p.B > p.A) { r.B.v++; r.A.d++; } else { r.A.e++; r.B.e++; }
  }
  N_lancesCamp(eventos, regras, ate).forEach(function (e) { if (e.kind === 'semana' && r[e.team] && N_somaDias(N_segunda(e.day), 6) < ate) r[e.team].perfeitas++; });
  var ordem = [r.A, r.B].sort(function (a, b) { return b.v - a.v || (b.gols - b.contra) - (a.gols - a.contra) || b.gols - a.gols || b.perfeitas - a.perfeitas; });
  return { times: r, ordem: ordem, rodadas: rodadas };
}

if (typeof module !== 'undefined') module.exports = { N_PONTOS: N_PONTOS, N_LIMITES: N_LIMITES, N_habsLance: N_habsLance, N_oficial: N_oficial, N_HABITOS_PADRAO: N_HABITOS_PADRAO, N_HABITOS_CONTAM: N_HABITOS_CONTAM, N_regras: N_regras, N_gol: N_gol, N_GOL_POR_INTEGRANTE: N_GOL_POR_INTEGRANTE, N_golExtra: N_golExtra, N_habConta: N_habConta, N_calc: N_calc, N_pts: N_pts, N_dataObj: N_dataObj, N_iso: N_iso, N_somaDias: N_somaDias, N_diasEntre: N_diasEntre, N_segunda: N_segunda, N_rodada: N_rodada, N_placar: N_placar, N_lances: N_lances, N_diasTreino: N_diasTreino, N_soTreino: N_soTreino, N_ptsEsporte: N_ptsEsporte, N_ptsMusc: N_ptsMusc, N_exigeFoto: N_exigeFoto, N_inicioCiclo: N_inicioCiclo, N_CAMP_INICIO: N_CAMP_INICIO, N_CAMP_SEMANAS: N_CAMP_SEMANAS, N_campFim: N_campFim, N_campeonato: N_campeonato, N_classicoTemporada: N_classicoTemporada };
