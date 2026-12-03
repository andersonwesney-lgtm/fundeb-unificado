/* Motor de cálculo: leitura das listas do Educacenso, classificação Fundeb e cálculo financeiro.
   Funciona no navegador (globais XLSX e JSZip) e no Node (para testes). */
(function (root) {
  'use strict';

  // ---------- utilidades ----------
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function blank(v) { var n = norm(v); return n === '' || n === '-' || n === '--' || n === 'nao se aplica'; }
  function hhmm(v) {
    if (v == null) return 0;
    if (typeof v === 'number') return v < 1 ? v * 24 : v; // Excel time fraction
    var m = String(v).match(/(\d+)\s*:\s*(\d+)/);
    return m ? (+m[1]) + (+m[2]) / 60 : 0;
  }
  function parseDate(v) {
    if (v instanceof Date) return v;
    if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000));
    var m = String(v || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null;
  }
  function codeStr(v) {
    if (v == null) return '';
    if (typeof v === 'number') return String(Math.round(v));
    return String(v).trim().replace(/\.0+$/, '');
  }

  // ---------- grupos e fatores ----------
  var GROUPS = [
    { key: 'creche_int', label: 'Creche integral', big: 'creche' },
    { key: 'creche_parc', label: 'Creche parcial', big: 'creche' },
    { key: 'pre_int', label: 'Pré-escola integral', big: 'pre' },
    { key: 'pre_parc', label: 'Pré-escola parcial', big: 'pre' },
    { key: 'ai', label: 'EF anos iniciais (parcial)', big: 'ai' },
    { key: 'af', label: 'EF anos finais (parcial)', big: 'af' },
    { key: 'ef_int', label: 'EF tempo integral', big: 'ef_int' },
    { key: 'em', label: 'Ensino médio (parcial)', big: 'outros' },
    { key: 'em_int', label: 'Ensino médio integral', big: 'outros' },
    { key: 'eja', label: 'EJA fundamental', big: 'eja' },
    { key: 'eja_fic', label: 'EJA integrada a FIC (fund.)', big: 'eja' },
    { key: 'eja_med', label: 'EJA médio', big: 'eja' },
    { key: 'eja_prof', label: 'EJA médio integrada à ed. profissional', big: 'outros' },
    { key: 'ee_creche', label: 'Ed. Especial – creche', big: 'ee' },
    { key: 'ee_pre', label: 'Ed. Especial – pré-escola', big: 'ee' },
    { key: 'ee_fund', label: 'Ed. Especial – fundamental', big: 'ee' },
    { key: 'ee_eja', label: 'Ed. Especial – EJA', big: 'ee' },
    { key: 'ee_em', label: 'Ed. Especial – médio', big: 'ee' },
    { key: 'aee', label: 'AEE (dupla matrícula)', big: 'aee' }
  ];
  var BIG = [
    { key: 'creche', label: 'Creche' },
    { key: 'pre', label: 'Pré-escola' },
    { key: 'ai', label: 'Anos Iniciais' },
    { key: 'af', label: 'Anos Finais' },
    { key: 'ef_int', label: 'EF Integral' },
    { key: 'eja', label: 'EJA' },
    { key: 'ee', label: 'Educação Especial' },
    { key: 'aee', label: 'AEE' },
    { key: 'outros', label: 'Ensino Médio / outros' }
  ];
  // Fatores VAAF / VAAT (Res. CIF nº 5/2024, tabela FNDE "Fatores de ponderação detalhados por segmento" 2026).
  // Campo: multiplicador aplicado aos segmentos regulares (não à Ed. Especial nem ao AEE).
  var DEFAULT_FACTORS = {
    creche_int: [1.55, 1.90], creche_parc: [1.25, 1.60],
    pre_int: [1.50, 1.88], pre_parc: [1.15, 1.50],
    ai: [1.00, 1.00], af: [1.10, 1.10], ef_int: [1.50, 1.50],
    em: [1.25, 1.25], em_int: [1.52, 1.52],
    eja: [1.00, 1.00], eja_fic: [1.00, 1.00], eja_med: [1.00, 1.00], eja_prof: [1.35, 1.35],
    ee_creche: [1.40, 1.60], ee_pre: [1.40, 1.50], ee_fund: [1.40, 1.40], ee_eja: [1.40, 1.40], ee_em: [1.40, 1.40],
    aee: [1.40, 1.40]
  };
  // Ed. Especial também tem versão Campo (detalhe FNDE: 1,61 / 1,84 / 1,725); só o AEE não recebe o multiplicador.
  var NO_CAMPO = { aee: 1, eja_prof: 1 };
  // Escola em terra indígena ou área remanescente de quilombo: multiplicador 1,40 (Res. CIF nº 5/2024; NT Conjunta nº 6/2026)
  var LOC_IQ = 1.4;

  // Localização diferenciada (Censo): categoria a partir do texto da lista
  function ldCat(v) {
    var t = norm(v);
    if (/assentamento/.test(t)) return 'assentamento';
    if (/tradicionais/.test(t)) return 'tradicionais';
    if (/quilomb/.test(t)) return 'quilombola';
    if (/indigena/.test(t)) return 'indigena';
    return '';
  }
  var LD_CATS = ['assentamento', 'tradicionais', 'quilombola', 'indigena'];

  // ---------- leitura das planilhas ----------
  function sheetRows(XLSX, buf) {
    var wb = XLSX.read(buf, { type: 'array', cellDates: false, raw: true });
    var ws = wb.Sheets[wb.SheetNames[0]];
    // As listas do Educacenso trazem a dimensão da planilha errada (A1): recalcula pelo conteúdo.
    var maxR = 0, maxC = 0;
    Object.keys(ws).forEach(function (k) {
      if (k.charAt(0) === '!') return;
      var a = XLSX.utils.decode_cell(k);
      if (a.r > maxR) maxR = a.r; if (a.c > maxC) maxC = a.c;
    });
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    return XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true, blankrows: false });
  }
  function parseList(rows, fileName) {
    var meta = {}, hdr = -1, cols = null, censo = null, kind = null;
    var oc = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i] || [];
      var nn = r.filter(function (c) { return c != null && String(c).trim() !== ''; });
      if (!nn.length) continue;
      nn.forEach(function (c) { var mm = String(c).match(/Censo Escolar (\d{4})/i); if (mm) censo = +mm[1]; });
      var first = String(nn[0]);
      if (hdr < 0 && nn.length === 2 && /:\s*$/.test(first)) { meta[norm(first.replace(/:\s*$/, ''))] = nn[1]; continue; }
      var oi = r.map(norm).indexOf('ordem');
      if (oi >= 0) { hdr = i; oc = oi; cols = r.map(norm); break; }
    }
    parseList.lastReason = '';
    if (hdr < 0) { parseList.lastReason = 'não é uma lista do Educacenso, pois não tem a linha de cabeçalho com a coluna "Ordem"'; return null; }
    var has = function (name) { return cols.indexOf(norm(name)) >= 0; };
    if (has('Tipo de turma')) kind = 'turmas';
    else if (has('Código da Matrícula')) kind = 'alunos';
    else if (has('Função que exerce na turma')) kind = 'prof';
    if (!kind) { parseList.lastReason = 'planilha do Educacenso que não é Relação de Turmas, de Alunos nem de Profissionais'; return null; }
    if (!codeStr(meta['codigo da escola'])) { parseList.lastReason = 'lista sem o código da escola no cabeçalho'; return null; }
    var data = [];
    for (var j = hdr + 1; j < rows.length; j++) {
      var row = rows[j] || [];
      if (row[oc] == null || String(row[oc]).trim() === '' || isNaN(+row[oc])) continue;
      var o = {};
      for (var k = 0; k < cols.length; k++) if (cols[k]) o[cols[k]] = row[k];
      data.push(o);
    }
    return {
      kind: kind, censo: censo, file: fileName,
      escola: {
        codigo: codeStr(meta['codigo da escola']), nome: String(meta['nome da escola'] || '').trim(),
        uf: String(meta['uf'] || '').trim(), municipio: String(meta['municipio'] || '').trim(),
        localizacao: String(meta['localizacao'] || '').trim(), dependencia: String(meta['dependencia administrativa'] || '').trim()
      },
      rows: data
    };
  }

  // Lê um zip (ArrayBuffer) com as listas (aceita zips aninhados). Retorna {lists, ignored}
  async function readZip(JSZip, XLSX, buf, onProgress) {
    var lists = [], ignored = [], seen = {}, sistema = 0;
    function ign(file, motivo, dup) { ignored.push({ file: file, motivo: motivo, dup: !!dup }); }
    async function walk(zipBuf, prefix) {
      var zip = await JSZip.loadAsync(zipBuf);
      var all = Object.keys(zip.files).filter(function (n) { return !zip.files[n].dir; });
      var names = all.filter(function (n) { return !/(^|\/)(__MACOSX|\.)/.test(n); });
      sistema += all.length - names.length;
      for (var i = 0; i < names.length; i++) {
        var n = names[i];
        if (onProgress) onProgress(i + 1, names.length, n);
        if (/\.zip$/i.test(n)) { await walk(await zip.files[n].async('arraybuffer'), prefix + n + '/'); continue; }
        if (!/\.(xlsx|xls|csv|ods)$/i.test(n)) { ign(prefix + n, 'não é planilha, e o sistema só lê .xlsx, .xls, .csv ou .ods'); continue; }
        try {
          var b = await zip.files[n].async('uint8array');
          var parsed = parseList(sheetRows(XLSX, b), prefix + n);
          if (!parsed) { ign(prefix + n, parseList.lastReason || 'não foi reconhecida como lista do Educacenso'); continue; }
          var sk = parsed.kind + '|' + parsed.escola.codigo;
          if (seen[sk]) { ign(prefix + n, 'repete a ' + ({ turmas: 'Relação de Turmas', alunos: 'Relação de Alunos', prof: 'Relação de Profissionais' })[parsed.kind] + ' de ' + (parsed.escola.nome || parsed.escola.codigo) + ', que já veio em ' + seen[sk] + ' e foi contada uma vez', true); continue; }
          seen[sk] = prefix + n;
          lists.push(parsed);
        } catch (e) { ign(prefix + n, 'não foi possível abrir a planilha: ' + (e.message || e)); }
      }
    }
    await walk(buf, '');
    return { lists: lists, ignored: ignored, sistema: sistema };
  }

  // Filtra as listas pela rede do ente: no Fundeb municipal só entram escolas municipais do município
  // (estaduais, federais e privadas ficam de fora; conveniadas não são identificáveis nas listas).
  function filterRede(lists) {
    var dn = function (l) { return norm(l.escola.dependencia); };
    var hasMun = lists.some(function (l) { return dn(l) === 'municipal'; });
    var rede = hasMun ? 'municipal' : (lists.some(function (l) { return dn(l) === 'estadual'; }) ? 'estadual' : '');
    var cnt = {};
    lists.forEach(function (l) { if (dn(l) === rede) { var m = l.escola.municipio + '|' + l.escola.uf; cnt[m] = (cnt[m] || 0) + 1; } });
    var mun = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0] || '';
    var keep = [], exc = {}, NOME = { municipal: 'Municipal', estadual: 'Estadual', federal: 'Federal', privada: 'Privada' };
    lists.forEach(function (l) {
      var d = dn(l), motivo = '';
      if (!rede) { keep.push(l); return; }
      if (d !== rede) {
        motivo = 'dependência ' + (NOME[d] || l.escola.dependencia || 'não informada') + ': não entra no Fundeb da rede ' + rede + (d === 'privada' ? ' (instituição conveniada com o poder público só entra pela matrícula conveniada, que as listas não identificam)' : '');
      } else if (rede === 'municipal' && (l.escola.municipio + '|' + l.escola.uf) !== mun) {
        motivo = 'escola municipal de outro município (' + l.escola.municipio + '/' + l.escola.uf + ')';
      } else if (rede === 'estadual' && l.escola.uf !== mun.split('|')[1]) {
        motivo = 'escola estadual de outra UF (' + l.escola.uf + ')';
      }
      if (!motivo) { keep.push(l); return; }
      var k = l.escola.codigo;
      if (!exc[k]) exc[k] = { file: (l.escola.nome || k) + ' (INEP ' + k + ')', motivo: motivo, dep: true, n: 0 };
      exc[k].n++;
    });
    var excluded = Object.keys(exc).map(function (k) { var e = exc[k]; e.motivo += '; ' + e.n + (e.n === 1 ? ' lista excluída' : ' listas excluídas'); return e; });
    return { lists: keep, excluded: excluded, rede: rede };
  }

  // ---------- classificação ----------
  function segOf(etapa, nasc, censo) {
    var e = norm(etapa);
    if (!e || e === 'nao se aplica') return null;
    if (/eja|jovens e adultos/.test(e)) {
      // NT 6/2026: EJA médio integrada à educação profissional (FIC ou técnico, etapas 67 e 74) tem fator 1,35;
      // o FIC integrado à EJA fundamental (etapa 73) fica na EJA Fundamental, contado uma vez.
      if (/medio/.test(e)) return /fic|qualificacao profissional|integrad|tecnic|profission/.test(e) ? 'eja_prof' : 'eja_med';
      if (/fic|qualificacao profissional|integrad/.test(e)) return 'eja_fic';
      return 'eja';
    }
    if (/creche/.test(e)) return 'creche';
    if (/pre-escola|pre escola/.test(e)) return 'pre';
    if (/infantil/.test(e)) { // unificada: idade em 31/03 do ano do Censo
      var d = parseDate(nasc);
      if (!d) return 'pre';
      var cut = Date.UTC(censo, 2, 31);
      var y4 = new Date(d.getTime()); y4.setUTCFullYear(d.getUTCFullYear() + 4);
      return y4.getTime() <= cut ? 'pre' : 'creche';
    }
    if (/fundamental/.test(e)) {
      var m = e.match(/(\d)\s*[º°o]\s*ano/) || e.match(/(\d)\s*ano(?!s)/);
      if (m) return (+m[1] <= 5) ? 'ai' : 'af';
      if (/anos iniciais/.test(e)) return 'ai';
      if (/anos finais/.test(e)) return 'af';
      return 'ai';
    }
    if (/medio|normal|magisterio/.test(e)) return 'em';
    return 'outro';
  }

  function classify(lists, opt) {
    opt = opt || {};
    var limiar = opt.limiarSemanal || 35;
    var schools = {}, turmas = {}, censo = null, municipio = '', uf = '';
    lists.forEach(function (l) {
      var c = l.escola.codigo;
      if (!schools[c]) schools[c] = { codigo: c, nome: l.escola.nome, localizacao: l.escola.localizacao, dependencia: l.escola.dependencia, files: {}, turmas: 0, prof: [], alunosLinhas: 0 };
      schools[c].files[l.kind] = (schools[c].files[l.kind] || 0) + 1;
      if (l.censo) censo = l.censo;
      if (l.escola.municipio) municipio = l.escola.municipio;
      if (l.escola.uf) uf = l.escola.uf;
      if (l.kind === 'turmas') l.rows.forEach(function (r) {
        var code = codeStr(r['codigo da turma']);
        var tipo = norm(r['tipo de turma']);
        turmas[code] = {
          code: code, escola: c, nome: r['nome da turma'], etapa: r['etapa de ensino'],
          tipo: /especializado|aee/.test(tipo) ? 'AEE' : (tipo === 'atividade complementar' ? 'AC' : 'ESC'),
          comAC: /com atividade complementar/.test(tipo),
          ch: hhmm(r['carga horaria semanal (hh:mm)']),
          localDif: r['local de funcionamento diferenciado da turma'],
          classeEspecial: norm(r['turma de educacao especial (classe especial)']) === 'sim',
          bilingue: norm(r['turma de educacao bilingue de surdos (classe bilingue de surdos)']) === 'sim',
          alternancia: Object.keys(r).some(function (k) { return /alternancia/.test(k) && norm(r[k]) === 'sim'; }),
          mediacao: r['tipo de mediacao didatico-pedagogica']
        };
        schools[c].turmas++;
      });
    });
    censo = censo || opt.censo || (new Date()).getFullYear();

    // alunos
    var students = {};
    lists.forEach(function (l) {
      if (l.kind !== 'alunos') return;
      schools[l.escola.codigo].alunosLinhas += l.rows.length;
      l.rows.forEach(function (r) {
        var id = codeStr(r['identificacao unica']) || ('N:' + norm(r['nome']) + '|' + r['data de nascimento']);
        var s = students[id];
        if (!s) s = students[id] = {
          id: id, nome: r['nome'], nasc: r['data de nascimento'],
          def: blank(r['tipo(s) de deficiencia(s), transtorno(s) do espectro autista e altas habilidades ou superdotacao']) ? '' : String(r['tipo(s) de deficiencia(s), transtorno(s) do espectro autista e altas habilidades ou superdotacao']),
          transt: blank(r['tipo(s) de transtorno(s) que impacta(m) o desenvolvimento da aprendizagem']) ? '' : String(r['tipo(s) de transtorno(s) que impacta(m) o desenvolvimento da aprendizagem']),
          povo: blank(r['povo indigena']) ? '' : String(r['povo indigena']),
          locDif: String(r['localizacao diferenciada de residencia'] || ''),
          vinc: []
        };
        // NT Conjunta nº 6/2026: residência rural inclui assentamento e povos/comunidades tradicionais
        var sch = schools[l.escola.codigo];
        sch.resIds = sch.resIds || {}; sch.resRural = sch.resRural || {};
        sch.resIds[id] = 1;
        var zr = norm(r['localizacao/zona de residencia']), ldr = norm(r['localizacao diferenciada de residencia']);
        if (zr === 'rural' || /assentamento|tradicionais/.test(ldr)) sch.resRural[id] = 1;
        var ldc = ldCat(ldr);
        if (ldc) { sch.resLD = sch.resLD || {}; (sch.resLD[ldc] = sch.resLD[ldc] || {})[id] = 1; }
        var tcode = codeStr(r['codigo da turma']);
        var t = turmas[tcode];
        var aeeTipo = blank(r['tipo de atendimento educacional especializado (aee)']) ? '' : String(r['tipo de atendimento educacional especializado (aee)']);
        var tipo = t ? t.tipo : (aeeTipo ? 'AEE' : (blank(r['etapa de ensino']) ? 'AC' : 'ESC'));
        // NT Conjunta nº 6/2026: só contam matrículas presenciais
        if (t && t.mediacao && norm(t.mediacao) !== 'presencial') tipo = 'NP';
        var etapa = r['etapa de ensino'];
        var multi = r['etapa de vinculo do(a) aluno(a) (para turmas do tipo multi)'];
        var isMulti = /multi/.test(norm(etapa)) || (t && /multi|correcao de fluxo/.test(norm(t.etapa)));
        if (!blank(multi)) etapa = multi;
        s.vinc.push({
          escola: l.escola.codigo, turma: tcode, turmaNome: r['nome da turma'], tipo: tipo, etapa: etapa, multi: !!isMulti && !blank(multi),
          ch: t ? t.ch : 0, semTurma: !t, aee: aeeTipo,
          hosp: String(r['recebe atendimento educacional em regime hospitalar ou domiciliar'] || ''),
          transp: norm(r['transporte escolar (sim/nao)']) === 'sim'
        });
      });
    });

    // profissionais
    lists.forEach(function (l) {
      if (l.kind !== 'prof') return;
      l.rows.forEach(function (r) {
        schools[l.escola.codigo].prof.push({
          id: codeStr(r['identificacao unica']), funcao: String(r['funcao que exerce na turma'] || ''),
          vinculo: String(r['situacao funcional / regime de contratacao / tipo de vinculo'] || ''),
          escolaridade: String(r['maior nivel de escolaridade concluido'] || ''), turma: codeStr(r['codigo da turma'])
        });
      });
    });

    // classificação por aluno
    var counts = {}; // key|campo -> n
    var countsEsp = {}; // PcD em tempo integral (segmento "Especial" do integral, mesmo fator)
    var countsSemSoma = {};
    var ldSeg = {}; // segmento|loc[|esp] -> {categoria de residência diferenciada: n} // cenário: integral apenas pela escolarização (sem somar AC/AEE)
    // Localização da matrícula (NT Conjunta nº 6/2026, aba Filtragem, coluna "Localização Diferenciada"):
    // escola em terra indígena/quilombo -> i/q; com opt.ldAluno, a residência do aluno também define:
    // comunidade quilombola -> q (×1,40); terra indígena -> i (×1,40); assentamento ou comunidades tradicionais -> campo.
    var ldAluno = opt.ldAluno !== false;
    function locOf(key, sc, ldA) {
      if (!sc || NO_CAMPO[key]) return '0';
      if (sc.loc === 'i' || sc.loc === 'q') return sc.loc;
      if (ldAluno && ldA === 'quilombola') return 'q';
      if (ldAluno && ldA === 'indigena') return 'i';
      if (ldAluno && (ldA === 'assentamento' || ldA === 'tradicionais')) return '1';
      return sc.loc;
    }
    function addAlt(key, loc) { var k = key + '|' + loc; countsSemSoma[k] = (countsSemSoma[k] || 0) + 1; }
    function keyFor(seg, pcd, integ) {
      if (pcd && (!integ || /^eja/.test(seg)) && seg !== 'outro') return { creche: 'ee_creche', pre: 'ee_pre', ai: 'ee_fund', af: 'ee_fund', em: 'ee_em', eja: 'ee_eja', eja_fic: 'ee_eja', eja_med: 'ee_eja', eja_prof: 'ee_eja' }[seg];
      if (seg === 'creche') return integ ? 'creche_int' : 'creche_parc';
      if (seg === 'pre') return integ ? 'pre_int' : 'pre_parc';
      if (seg === 'ai' || seg === 'af') return integ ? 'ef_int' : seg;
      if (seg === 'em') return integ ? 'em_int' : 'em';
      if (seg === 'eja' || seg === 'eja_fic' || seg === 'eja_med' || seg === 'eja_prof') return seg;
      return null;
    }
    function add(key, loc, sc) {
      var k = key + '|' + loc; counts[k] = (counts[k] || 0) + 1;
      if (sc) { sc.mat[key] = (sc.mat[key] || 0) + 1; }
    }
    Object.keys(schools).forEach(function (c) {
      var S = schools[c]; S.mat = {}; S.integral = 0; S.pcd = 0; S.ejaPris = 0;
      var nRes = Object.keys(S.resIds || {}).length, nRur = Object.keys(S.resRural || {}).length;
      S.pctRural = nRes ? nRur / nRes : 0;
      S.rural = norm(S.localizacao) === 'rural';
      // Campo (NT Conjunta nº 6/2026): escola rural OU escola urbana com 50% ou mais de alunos de residência rural
      S.campoRes = !S.rural && nRes > 0 && S.pctRural >= 0.5 - 1e-12;
      // Localização diferenciada da escola (cadastro do Censo; não vem nas listas, informada pelo usuário)
      S.locDif = ((opt.locDifEscola || {})[c]) || '';
      S.campoLD = !S.rural && !S.campoRes && (S.locDif === 'assentamento' || S.locDif === 'tradicionais');
      S.campo = S.rural || S.campoRes || S.campoLD;
      // código de localização Fundeb: i = terra indígena (×1,40), q = área remanescente de quilombo (×1,40), 1 = campo, 0 = urbano
      S.loc = S.locDif === 'indigena' ? 'i' : S.locDif === 'quilombola' ? 'q' : S.campo ? '1' : '0';
      S.resLDn = {}; S.resLDpct = {};
      LD_CATS.forEach(function (k) { var n = Object.keys((S.resLD || {})[k] || {}).length; S.resLDn[k] = n; S.resLDpct[k] = nRes ? n / nRes : 0; });
      S.matLD = {};
    });
    var nEsc = 0;
    var flags = { duplicados: [], soAEE: 0, soAC: 0, semTurma: 0, multi: 0, eiUnificada: 0, hosp: 0, transtSemDef: 0, integralPorAEE: 0, integralPorAC: 0, eeIntegral: 0, outrosSeg: [], indigenaQuilombola: 0, idadeForaEtapa: 0 };
    var detail = [];
    Object.keys(students).forEach(function (id) {
      var s = students[id];
      var esc = s.vinc.filter(function (v) { return v.tipo === 'ESC'; });
      var ac = s.vinc.filter(function (v) { return v.tipo === 'AC'; });
      var aee = s.vinc.filter(function (v) { return v.tipo === 'AEE'; });
      if (esc.some(function (v) { return v.semTurma; }) || aee.some(function (v) { return v.semTurma; })) flags.semTurma++;
      var primary = null;
      if (esc.length) {
        primary = esc.slice().sort(function (a, b) { return b.ch - a.ch; })[0];
        if (esc.length > 1) flags.duplicados.push({ id: id, nome: s.nome, escolas: esc.map(function (v) { return schools[v.escola] ? schools[v.escola].nome : v.escola; }) });
      }
      var seenT = {}, chAC = 0, chAEE = 0;
      ac.forEach(function (v) { if (!seenT[v.turma]) { seenT[v.turma] = 1; chAC += v.ch; } });
      aee.forEach(function (v) { if (!seenT[v.turma]) { seenT[v.turma] = 1; chAEE += v.ch; } });
      var chEsc = primary ? primary.ch : 0;
      var total = chEsc + chAC + chAEE;
      var integral = !!primary && total >= limiar - 1e-9;
      var pcd = !!s.def;
      var rec = { id: id, nome: s.nome, nasc: s.nasc, escola: '', localizacao: '', etapa: '', segmento: '', grupo: '', campo: false, pcd: pcd, deficiencia: s.def, chEsc: chEsc, chAC: chAC, chAEE: chAEE, chTotal: total, integral: integral, aee: aee.length > 0, obs: [] };
      if (s.transt && !pcd) flags.transtSemDef++;
      if (/indigena|quilombola|assentamento|tradicionais/.test(norm(s.locDif))) flags.indigenaQuilombola++;
      if (primary) {
        var sc = schools[primary.escola];
        var campo = !!(sc && sc.campo);
        var ldA = ldCat(s.locDif);
        if (ldA && sc) sc.matLD[ldA] = (sc.matLD[ldA] || 0) + 1;
        var seg = segOf(primary.etapa, s.nasc, censo);
        if (/infantil/.test(norm(primary.etapa)) && !/creche|pre-escola/.test(norm(primary.etapa))) { flags.eiUnificada++; rec.obs.push('EI unificada: classificada pela idade em 31/03'); }
        if (primary.multi) { flags.multi++; rec.obs.push('Turma multi: etapa do vínculo'); }
        if (norm(primary.hosp).indexOf('hospital') >= 0 || norm(primary.hosp).indexOf('domicil') >= 0) { if (!/nao recebe/.test(norm(primary.hosp))) flags.hosp++; }
        // idade fora da etapa (creche >= 4 anos ou pré < 4 em 31/03)
        var d = parseDate(s.nasc);
        if (d && (seg === 'creche' || seg === 'pre')) {
          var y4 = new Date(d.getTime()); y4.setUTCFullYear(d.getUTCFullYear() + 4);
          var is4 = y4.getTime() <= Date.UTC(censo, 2, 31);
          if ((seg === 'creche' && is4) || (seg === 'pre' && !is4)) flags.idadeForaEtapa++;
        }
        var key;
        if (pcd && (!integral || /^eja/.test(seg)) && seg !== 'outro') {
          key = { creche: 'ee_creche', pre: 'ee_pre', ai: 'ee_fund', af: 'ee_fund', em: 'ee_em', eja: 'ee_eja', eja_fic: 'ee_eja', eja_med: 'ee_eja', eja_prof: 'ee_eja' }[seg];
        } else {
          if (pcd && integral) flags.eeIntegral++;
          if (seg === 'creche') key = integral ? 'creche_int' : 'creche_parc';
          else if (seg === 'pre') key = integral ? 'pre_int' : 'pre_parc';
          else if (seg === 'ai' || seg === 'af') key = integral ? 'ef_int' : seg;
          else if (seg === 'em') key = integral ? 'em_int' : 'em';
          else if (seg === 'eja' || seg === 'eja_fic' || seg === 'eja_med' || seg === 'eja_prof') key = seg;
          else { key = null; flags.outrosSeg.push(String(primary.etapa)); }
        }
        if (integral && chEsc < limiar) { if (chAEE > 0) flags.integralPorAEE++; else if (chAC > 0) flags.integralPorAC++; }
        var keyAlt = keyFor(seg, pcd, !!primary && chEsc >= limiar - 1e-9);
        if (keyAlt) addAlt(keyAlt, locOf(keyAlt, sc, ldA));
        if (key) {
          add(key, locOf(key, sc, ldA), sc);
          if (ldA) { var kl = key + '|' + locOf(key, sc, ldA) + (pcd && integral && !/^ee_/.test(key) ? '|esp' : ''); ldSeg[kl] = ldSeg[kl] || {}; ldSeg[kl][ldA] = (ldSeg[kl][ldA] || 0) + 1; }
          if (integral && sc) sc.integral++;
          if (pcd && sc) sc.pcd++;
          if (pcd && integral && !/^ee_/.test(key)) { var ke = key + '|' + locOf(key, sc, ldA); countsEsp[ke] = (countsEsp[ke] || 0) + 1; }
          var tp = turmas[primary.turma];
          if (sc && /^eja|ee_eja/.test(key) && tp && /prisional|socioeducativ/.test(norm(tp.localDif))) sc.ejaPris++;
          nEsc++;
        }
        rec.escola = sc ? sc.nome : primary.escola; rec.localizacao = sc ? sc.localizacao : '';
        rec.etapa = String(primary.etapa || ''); rec.segmento = seg; rec.grupo = key || '(não computado)'; rec.campo = !!key && locOf(key, sc, ldA) === '1'; rec.locFundeb = key ? locOf(key, sc, ldA) : ''; rec.locDif = sc ? sc.locDif : ''; rec.resLocDif = s.locDif;
      } else {
        if (aee.length) { flags.soAEE++; rec.obs.push('Somente AEE na rede (escolarização em outra rede)'); }
        else if (ac.length) { flags.soAC++; rec.obs.push('Somente atividade complementar'); }
        rec.grupo = '(sem escolarização na rede)';
        var sc0 = schools[(aee[0] || ac[0] || {}).escola];
        rec.escola = sc0 ? sc0.nome : ''; rec.localizacao = sc0 ? sc0.localizacao : '';
      }
      if (aee.length) {
        var scA = schools[aee[0].escola];
        add('aee', '0', scA); addAlt('aee', '0');
      }
      detail.push(rec);
    });

    // contagem de casos de turma
    var turmaFlags = { salaAnexa: 0, alternancia: 0, classeEspecial: 0, bilingue: 0, naoPresencial: 0, aee: 0, ac: 0, esc: 0 };
    Object.keys(turmas).forEach(function (k) {
      var t = turmas[k];
      if (t.tipo === 'AEE') turmaFlags.aee++; else if (t.tipo === 'AC') turmaFlags.ac++; else turmaFlags.esc++;
      if (/anexa/.test(norm(t.localDif))) turmaFlags.salaAnexa++;
      if (/prisional|socioeducativ/.test(norm(t.localDif))) turmaFlags.prisional = (turmaFlags.prisional || 0) + 1;
      if (t.alternancia) turmaFlags.alternancia++;
      if (t.classeEspecial) turmaFlags.classeEspecial++;
      if (t.bilingue) turmaFlags.bilingue++;
      if (t.mediacao && norm(t.mediacao) !== 'presencial') turmaFlags.naoPresencial++;
    });

    // profissionais (rede)
    var profAll = {}, docentes = {}, tempor = {}, apoio = {}, auxiliar = {}, superior = {};
    Object.keys(schools).forEach(function (c) {
      schools[c].docentes = {}; schools[c].temp = {};
      schools[c].prof.forEach(function (p) {
        profAll[p.id] = 1;
        var f = norm(p.funcao), v = norm(p.vinculo);
        if (/apoio escolar/.test(v) || /apoio escolar/.test(f)) apoio[p.id] = 1;
        else if (/auxiliar|assistente/.test(v) || /auxiliar|assistente/.test(f)) auxiliar[p.id] = 1;
        if (/docente/.test(f)) { docentes[p.id] = 1; schools[c].docentes[p.id] = 1; if (/temporari/.test(v)) { tempor[p.id] = 1; schools[c].temp[p.id] = 1; } if (/superior/.test(norm(p.escolaridade))) superior[p.id] = 1; }
      });
    });
    var nd = Object.keys(docentes).length;

    return {
      censo: censo, municipio: municipio, uf: uf,
      schools: Object.keys(schools).map(function (c) { var s = schools[c]; return { codigo: s.codigo, nome: s.nome, localizacao: s.localizacao, campo: !!s.campo, campoRes: !!s.campoRes, campoLD: !!s.campoLD, locDif: s.locDif, loc: s.loc, pctRural: s.pctRural, resLDn: s.resLDn, resLDpct: s.resLDpct, matLD: s.matLD, dependencia: s.dependencia, files: s.files, turmas: s.turmas, alunosLinhas: s.alunosLinhas, mat: s.mat, integral: s.integral, pcd: s.pcd, ejaPris: s.ejaPris, docentes: Object.keys(s.docentes).length, temporarios: Object.keys(s.temp).length }; })
        .sort(function (a, b) { return a.nome.localeCompare(b.nome); }),
      counts: counts, countsEsp: countsEsp, ldSeg: ldSeg, ldAluno: ldAluno, countsSemSoma: countsSemSoma, nEsc: nEsc, nTurmas: Object.keys(turmas).length, flags: flags, turmaFlags: turmaFlags, detail: detail,
      nAlunos: Object.keys(students).length,
      prof: { total: Object.keys(profAll).length, docentes: nd, temporarios: Object.keys(tempor).length, apoio: Object.keys(apoio).length, auxiliares: Object.keys(auxiliar).length, superior: Object.keys(superior).length },
      limiar: limiar
    };
  }

  // ---------- agregações ----------
  function byGroup(counts) {
    var g = {};
    GROUPS.forEach(function (x) { g[x.key] = { total: 0, campo: 0, urbano: 0, indigena: 0, quilombola: 0 }; });
    Object.keys(counts).forEach(function (k) {
      var p = k.split('|'); var key = p[0], l = p[1];
      if (!g[key]) g[key] = { total: 0, campo: 0, urbano: 0, indigena: 0, quilombola: 0 };
      g[key].total += counts[k];
      if (l === '1') g[key].campo += counts[k]; else if (l === 'i') g[key].indigena += counts[k]; else if (l === 'q') g[key].quilombola += counts[k]; else g[key].urbano += counts[k];
    });
    return g;
  }
  function weighted(counts, P) {
    // retorna MP por grupo e totais
    var F = P.fatores, m = P.fatorCampo, nse = P.nse, drec = P.drec;
    var out = { mpf: 0, mpt: 0, n: 0, byGroup: {}, byBig: {} };
    BIG.forEach(function (b) { out.byBig[b.key] = { n: 0, mpf: 0, mpt: 0 }; });
    Object.keys(counts).forEach(function (k) {
      var p = k.split('|'); var key = p[0], l = p[1], n = counts[k];
      var f = F[key] || [1, 1];
      var cm = NO_CAMPO[key] ? 1 : l === '1' ? m : (l === 'i' || l === 'q') ? LOC_IQ : 1;
      var mpf = n * f[0] * cm * nse * drec;
      var mpt = n * f[1] * cm * nse;
      var gb = out.byGroup[key] || (out.byGroup[key] = { n: 0, mpf: 0, mpt: 0 });
      gb.n += n; gb.mpf += mpf; gb.mpt += mpt;
      var big = (GROUPS.filter(function (g) { return g.key === key; })[0] || { big: 'outros' }).big;
      out.byBig[big].n += n; out.byBig[big].mpf += mpf; out.byBig[big].mpt += mpt;
      out.mpf += mpf; out.mpt += mpt; out.n += n;
    });
    return out;
  }
  function finance(mpf, mpt, P, rt) {
    var vaafRef = P.recebeVAAF ? P.vaafMin : P.vaafEstadual;
    var fundo = mpf * vaafRef;
    var complVAAF = P.recebeVAAF ? fundo * P.shareComplVAAF : 0;
    var vaatAntes = mpt > 0 ? rt / mpt : 0;
    var complVAAT = (P.vaatElegivel && vaatAntes < P.vaatMin) ? (P.vaatMin - vaatAntes) * mpt : 0;
    return { fundo: fundo, contrib: fundo - complVAAF, complVAAF: complVAAF, complVAAT: complVAAT, vaar: P.vaar, total: fundo + complVAAT + P.vaar, mpf: mpf, mpt: mpt, rt: rt, vaatAntes: vaatAntes, vaafMin: P.vaafMin, vaatMin: P.vaatMin };
  }

  var api = { GROUPS: GROUPS, BIG: BIG, DEFAULT_FACTORS: DEFAULT_FACTORS, NO_CAMPO: NO_CAMPO, LOC_IQ: LOC_IQ, LD_CATS: LD_CATS, ldCat: ldCat, readZip: readZip, filterRede: filterRede, parseList: parseList, sheetRows: sheetRows, classify: classify, byGroup: byGroup, weighted: weighted, finance: finance, norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FundebEngine = api;
})(this);
