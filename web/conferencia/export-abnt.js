/* Exportação do relatório em .docx e .pdf no padrão ABNT (NBR 14724, NBR 6023, NBR 6024, NBR 6027).
   Lê o relatório já renderizado (#report) e monta um modelo único usado pelos dois formatos. */
(function (root) {
  'use strict';

  // ---------- modelo ----------
  function runsOf(node, st, out) {
    st = st || {}; out = out || [];
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { var t = n.textContent.replace(/[ \t\r\n]+/g, ' '); if (t) out.push({ text: t, b: !!st.b, sub: !!st.sub }); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName.toLowerCase();
      if (tag === 'br') { out.push({ text: ' ', b: !!st.b }); return; }
      if (n.classList && n.classList.contains('tag')) { /* etiqueta visual: mantém o texto */ }
      runsOf(n, { b: st.b || tag === 'strong' || tag === 'b', sub: st.sub || tag === 'sub' }, out);
    });
    return out;
  }
  function trimRuns(r) {
    if (r.length) { r[0].text = r[0].text.replace(/^[ \t\r\n]+/, ''); r[r.length - 1].text = r[r.length - 1].text.replace(/[ \t\r\n]+$/, ''); }
    return r.filter(function (x) { return x.text; });
  }
  function txt(node) { return runsOf(node).map(function (r) { return r.sub ? ' ' + r.text : r.text; }).join('').replace(/[ \t\r\n]+/g, ' ').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ""); }
  function tableOf(tw) {
    var t = tw.querySelector('table'); if (!t) return null;
    var head = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return txt(th); });
    var rows = Array.prototype.map.call(t.querySelectorAll('tbody tr'), function (tr) {
      return { bold: tr.classList.contains('tot') || tr.classList.contains('sub'), cells: Array.prototype.map.call(tr.children, function (td) { return txt(td); }) };
    });
    return { t: 'table', head: head, rows: rows, cap: t.getAttribute('data-caption') || '', left: (t.getAttribute('data-left') || '').split(',').filter(Boolean).map(Number) };
  }
  function buildModel(reportEl, info) {
    var sections = [];
    reportEl.querySelectorAll(':scope > section').forEach(function (sec) {
      var h3 = sec.querySelector('h3');
      var num = h3.querySelector('.n') ? h3.querySelector('.n').textContent.trim() : String(sections.length + 1);
      var title = txt(h3).replace(new RegExp('^' + num + '\\s*'), '');
      var blocks = [], sub = 0;
      Array.prototype.forEach.call(sec.children, function (el) {
        if (el === h3) return;
        var cls = el.classList;
        if (el.tagName === 'H4') { sub++; blocks.push({ t: 'h2', num: num + '.' + sub, text: txt(el) }); }
        else if (el.tagName === 'P') { var r = trimRuns(runsOf(el)); if (r.length) blocks.push({ t: 'p', runs: r, note: cls.contains('note') }); }
        else if (el.tagName === 'UL' || el.tagName === 'OL') blocks.push({ t: 'list', items: Array.prototype.map.call(el.querySelectorAll(':scope > li'), function (li) { return trimRuns(runsOf(li)); }) });
        else if (cls.contains('tw')) { var tb = tableOf(el); if (tb) blocks.push(tb); }
        else if (cls.contains('kpis')) {
          blocks.push({ t: 'table', head: ['Fonte', 'Total do repasse', 'Variação'], rows: Array.prototype.map.call(el.querySelectorAll('.kpi'), function (k) {
            return { bold: k.classList.contains('main'), cells: [txt(k.querySelector('.l')), txt(k.querySelector('.v')), txt(k.querySelector('.d')) || '—'] };
          }) });
        } else if (cls.contains('finding')) {
          var r2 = runsOf(el); if (r2.length) { r2[0].b = true; r2[0].text = r2[0].text.replace(/:?\s*$/, ': '); }
          blocks.push({ t: 'p', runs: trimRuns(r2) });
        }
      });
      // título de cada tabela: subtítulo imediatamente anterior ou título da seção
      var last = null;
      blocks.forEach(function (b) { if (b.t === 'h2') last = b.text; else if (b.t === 'table') { b.caption = b.cap || last || title; last = null; } else last = null; });
      sections.push({ num: num, title: title, blocks: blocks });
    });
    var nT = 0;
    sections.forEach(function (s) { s.blocks.forEach(function (b) { if (b.t === 'table') b.n = ++nT; }); });
    return Object.assign({ sections: sections }, info);
  }

  function referencias(info) {
    return [
      'BRASIL. Lei nº 14.113, de 25 de dezembro de 2020. Regulamenta o Fundo de Manutenção e Desenvolvimento da Educação Básica e de Valorização dos Profissionais da Educação (Fundeb), de que trata o art. 212-A da Constituição Federal; revoga dispositivos da Lei nº 11.494, de 20 de junho de 2007; e dá outras providências. Diário Oficial da União: seção 1, Brasília, DF, 25 dez. 2020.',
      'BRASIL. Ministério da Educação; Ministério da Fazenda. Portaria Interministerial MEC/MF nº 14, de 29 de dezembro de 2025. Estabelece os parâmetros operacionais do Fundeb para o exercício de 2026. Diário Oficial da União: seção 1, Brasília, DF, 2025.',
      'BRASIL. Ministério da Educação. Comissão Intergovernamental de Financiamento para a Educação Básica de Qualidade. Resolução nº 5, de 26 de julho de 2024. Aprova as diferenças e ponderações aplicáveis à distribuição dos recursos do Fundeb. Diário Oficial da União: seção 1, Brasília, DF, 2024.',
      'FUNDO NACIONAL DE DESENVOLVIMENTO DA EDUCAÇÃO (Brasil). Fatores de ponderação detalhados por segmento de ensino: Fundeb 2026. Brasília, DF: FNDE, 2026. Disponível em: https://www.gov.br/fnde/pt-br/acesso-a-informacao/acoes-e-programas/financiamento/fundeb. Acesso em: ' + info.acesso + '.',
      'INSTITUTO NACIONAL DE ESTUDOS E PESQUISAS EDUCACIONAIS ANÍSIO TEIXEIRA. Censo Escolar da Educação Básica ' + info.censo + ': relações de turmas, alunos e profissionais escolares das escolas da rede (Educacenso). Brasília, DF: Inep, ' + info.censo + '.',
      'TECH PLAY EDU. Fundeb ' + info.anoAlvo + ' em números: previsão por ente federado. [S. l.]: Tech Play Edu, ' + info.censo + '. Base de dados digital.'
    ];
  }

  // ---------- DOCX ----------
  function x(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function wr(text, o) {
    o = o || {};
    var rp = (o.b ? '<w:b/>' : '') + (o.caps ? '<w:caps/>' : '') + (o.sub ? '<w:vertAlign w:val="subscript"/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '');
    return '<w:r>' + (rp ? '<w:rPr>' + rp + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(text) + '</w:t></w:r>';
  }
  function wp(content, o) {
    o = o || {};
    var pp = (o.style ? '<w:pStyle w:val="' + o.style + '"/>' : '') + (o.pageBreak ? '<w:pageBreakBefore/>' : '') + (o.keepNext ? '<w:keepNext/>' : '') +
      (o.spacing ? '<w:spacing ' + o.spacing + '/>' : '') + (o.ind ? '<w:ind ' + o.ind + '/>' : '') + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '') + (o.sect || '');
    return '<w:p>' + (pp ? '<w:pPr>' + pp + '</w:pPr>' : '') + (content || '') + '</w:p>';
  }
  function runsXml(runs, o) { return runs.map(function (r) { return wr(r.text, Object.assign({}, o, { b: r.b || (o && o.b), sub: r.sub })); }).join(''); }
  var SECT = function (o) {
    return '<w:sectPr>' + (o.header ? '<w:headerReference w:type="default" r:id="rIdHdr"/>' : '') + '<w:type w:val="nextPage"/>' + (o.start ? '' : '') + '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1134" w:bottom="1134" w:left="1701" w:header="1134" w:footer="709" w:gutter="0"/>' + (o.start ? '<w:pgNumType w:start="' + o.start + '"/>' : '') + (o.vAlign ? '<w:vAlign w:val="' + o.vAlign + '"/>' : '') + '</w:sectPr>';
  };
  function docTable(b) {
    var ncol = b.head.length, TW = 9071, sz = 20, cw = 96;
    function widths() {
      var w = [];
      for (var i = 1; i < ncol; i++) {
        var m = 0;
        b.rows.forEach(function (r) { m = Math.max(m, String(r.cells[i] || '').length + 1); });
        if ((b.left || []).indexOf(i) >= 0) m = Math.min(m, 22);
        String(b.head[i] || '').split(' ').forEach(function (t) { m = Math.max(m, t.length + 2); });
        w.push(Math.round(Math.min(m, 26) * cw + 140));
      }
      return w;
    }
    var w = widths(), sum = w.reduce(function (a, c) { return a + c; }, 0);
    if (TW - sum < 2600) { sz = 16; cw = 80; w = widths(); sum = w.reduce(function (a, c) { return a + c; }, 0); }
    if (TW - sum < 1700) { sz = 15; cw = 74; w = widths(); sum = w.reduce(function (a, c) { return a + c; }, 0); }
    var first = Math.max(1700, TW - sum);
    if (first + sum > TW) { var k = (TW - first) / sum; w = w.map(function (c) { return Math.floor(c * k); }); }
    var cols = [first].concat(w);
    var grid = '<w:tblGrid>' + cols.map(function (c) { return '<w:gridCol w:w="' + c + '"/>'; }).join('') + '</w:tblGrid>';
    function cell(t, i, bold, hdr) {
      var tcp = '<w:tcPr><w:tcW w:w="' + cols[i] + '" w:type="dxa"/>' + (hdr ? '<w:tcBorders><w:top w:val="single" w:sz="8" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:color="000000"/></w:tcBorders>' : '') + (i > 0 && !hdr && String(t).length < 20 && (b.left || []).indexOf(i) < 0 ? '<w:noWrap/>' : '') + '</w:tcPr>';
      return '<w:tc>' + tcp + wp(wr(t, { b: bold, sz: sz }), { style: 'TabelaTexto', jc: (i === 0 || (b.left || []).indexOf(i) >= 0) ? 'left' : 'right' }) + '</w:tc>';
    }
    var h = '<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' + b.head.map(function (t, i) { return cell(t, i, true, true); }).join('') + '</w:tr>';
    var rows = b.rows.map(function (r) { return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.cells.map(function (t, i) { return cell(t, i, r.bold, false); }).join('') + '</w:tr>'; }).join('');
    return '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="8" w:color="000000"/><w:bottom w:val="single" w:sz="8" w:color="000000"/></w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="57" w:type="dxa"/><w:right w:w="57" w:type="dxa"/></w:tblCellMar></w:tblPr>' + grid + h + rows + '</w:tbl>';
  }
  function logoRun(cx, cy) {
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="1" name="Logo Tech Play Edu"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  function pageNumField() {
    // a capa (seção 1) não é numerada; a seção 2 (folha de rosto e sumário) começa em 1 e a numeração continua no texto
    return '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>3</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  }
  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:firstLine="709"/><w:jc w:val="both"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pageBreakBefore/><w:spacing w:before="0" w:after="360"/><w:ind w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:caps/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="360"/><w:ind w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="TituloSemIndicativo"><w:name w:val="Título sem indicativo"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:pageBreakBefore/><w:spacing w:before="0" w:after="360"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:caps/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Centro"><w:name w:val="Centralizado"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Legenda"><w:name w:val="Título de tabela"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="60" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Fonte"><w:name w:val="Fonte de tabela"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="60" w:after="240" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="TabelaTexto"><w:name w:val="Texto de tabela"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Alinea"><w:name w:val="Alínea"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="1134" w:hanging="425" w:firstLine="0"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Nota"><w:name w:val="Nota"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto" w:before="120" w:after="120"/><w:ind w:firstLine="0"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Referencia"><w:name w:val="Referência"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto" w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Natureza"><w:name w:val="Natureza do trabalho"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:line="240" w:lineRule="auto"/><w:ind w:left="4536" w:firstLine="0"/><w:jc w:val="both"/></w:pPr><w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="TOC1"><w:name w:val="toc 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9061"/></w:tabs><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr><w:rPr><w:b/><w:caps/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="TOC2"><w:name w:val="toc 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9061"/></w:tabs><w:ind w:firstLine="0"/><w:jc w:val="left"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/><w:jc w:val="right"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '</w:styles>';

  function buildDocx(JSZip, M) {
    var body = '';
    var CM = function (cm) { return Math.round(cm * 567); };
    // Capa
    if (M.logoB64) body += wp(logoRun(1620000, Math.round(1620000 * 570 / 1059)), { style: 'Centro' });
    body += wp(wr(M.instituicao, { b: true, caps: true }), { style: 'Centro', spacing: 'w:before="120"' });
    body += wp(wr(M.unidade, { caps: true }), { style: 'Centro' });
    body += wp(wr(M.titulo, { b: true, caps: true }), { style: 'Centro', spacing: 'w:before="' + CM(6) + '"' });
    body += wp(wr(M.subtitulo), { style: 'Centro', spacing: 'w:before="120"' });
    body += wp(wr(M.local, { caps: true }), { style: 'Centro', spacing: 'w:before="' + CM(7.5) + '"' });
    body += wp(wr(String(M.ano)), { style: 'Centro', sect: SECT({}) });
    // Folha de rosto
    body += wp(wr(M.instituicao, { b: true, caps: true }), { style: 'Centro' });
    body += wp(wr(M.titulo, { b: true, caps: true }), { style: 'Centro', spacing: 'w:before="' + CM(6) + '"' });
    body += wp(wr(M.subtitulo), { style: 'Centro', spacing: 'w:before="120" w:after="' + CM(1.5) + '"' });
    body += wp(wr(M.natureza), { style: 'Natureza' });
    body += wp(wr(M.local, { caps: true }), { style: 'Centro', spacing: 'w:before="' + CM(6) + '"' });
    body += wp(wr(String(M.ano)), { style: 'Centro' });
    // Sumário (campo TOC com entradas pré-preenchidas; o Word atualiza as páginas ao abrir)
    body += wp(wr('Sumário'), { style: 'TituloSemIndicativo' });
    var toc = '';
    M.sections.forEach(function (s) {
      toc += wp(wr(s.num + ' ' + s.title) + '<w:r><w:tab/></w:r>', { style: 'TOC1' });
      s.blocks.forEach(function (b) { if (b.t === 'h2') toc += wp(wr(b.num + ' ' + b.text) + '<w:r><w:tab/></w:r>', { style: 'TOC2' }); });
    });
    toc += wp(wr('Referências') + '<w:r><w:tab/></w:r>', { style: 'TOC1' });
    body += '<w:p><w:pPr><w:pStyle w:val="TOC1"/></w:pPr><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r></w:p>' +
      toc + '<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
    body += wp('', { sect: SECT({ start: 1 }) });
    // Texto
    M.sections.forEach(function (s) {
      body += wp(wr(s.num + ' ' + s.title), { style: 'Heading1' });
      s.blocks.forEach(function (b) {
        if (b.t === 'h2') body += wp(wr(b.num + ' ' + b.text), { style: 'Heading2' });
        else if (b.t === 'p') body += wp(runsXml(b.runs), b.note ? { style: 'Nota' } : {});
        else if (b.t === 'list') b.items.forEach(function (it, i) { body += wp(wr(String.fromCharCode(97 + (i % 26)) + ')') + '<w:r><w:tab/></w:r>' + runsXml(it) + wr(i === b.items.length - 1 ? '.' : ';').replace(/<w:t[^>]*>[.;]<\/w:t>/, function (m) { return /[.;:]$/.test(it.length ? it[it.length - 1].text : '') ? '<w:t></w:t>' : m; }), { style: 'Alinea' }); });
        else if (b.t === 'table') {
          body += wp(wr('Tabela ' + b.n + ' – ' + b.caption), { style: 'Legenda' });
          body += docTable(b);
          body += wp(wr(M.fonteTabela), { style: 'Fonte' });
        }
      });
    });
    body += wp(wr('Referências'), { style: 'TituloSemIndicativo' });
    M.referencias.forEach(function (r) { body += wp(wr(r), { style: 'Referencia' }); });
    body += SECT({ header: true });

    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    var docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + body + '</w:body></w:document>';
    var header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ' + NS + '>' + wp(pageNumField(), { style: 'Header' }) + '</w:hdr>';
    var zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(M.titulo + ' – ' + M.subtitulo) + '</dc:title><dc:creator>' + x(M.instituicao) + '</dc:creator><dc:language>pt-BR</dc:language></cp:coreProperties>');
    zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdHdr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' + (M.logoB64 ? '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : '') + '</Relationships>');
    zip.file('word/document.xml', docXml);
    zip.file('word/styles.xml', STYLES);
    zip.file('word/settings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="true"/><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>');
    zip.file('word/header1.xml', header);
    if (M.logoB64) zip.file('word/media/logo.png', M.logoB64, { base64: true });
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  // ---------- PDF ----------
  function pdfSafe(s) {
    return String(s == null ? '' : s).replace(/Δ/g, 'Var. ').replace(/[−‒]/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/×/g, 'x').replace(/÷/g, '/').replace(/[  ]/g, '\u00a0').replace(/[^\u0000-ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, '');
  }
  function buildPdf(jsPDF, M) {
    var doc = new jsPDF({ unit: 'mm', format: 'a4' });
    var L = 30, R = 20, T = 30, B = 20, W = 210 - L - R, H = 297;
    var LH = 12 * 1.5 * 0.3528; // 1,5 de entrelinha em mm
    var y = T, heads = [];
    function font(style, size) { doc.setFont('times', style || 'normal'); doc.setFontSize(size || 12); }
    function need(h) { if (y + h > H - B) { doc.addPage(); y = T; } }
    function centered(text, yy, style, size) { font(style, size); doc.text(pdfSafe(text), 105 + (L - R) / 2, yy, { align: 'center', maxWidth: W }); }
    // parágrafo justificado com recuo de primeira linha e trechos em negrito
    function para(runs, o) {
      o = o || {};
      var size = o.size || 12, lh = o.lh || LH, indent = o.indent == null ? 12.5 : o.indent, left = L + (o.left || 0), width = W - (o.left || 0);
      var words = [];
      runs.forEach(function (r) { pdfSafe(r.text).split(/([ \t\r\n]+)/).forEach(function (w) { if (!w) return; if (/^[ \t\r\n]+$/.test(w)) { if (words.length) words[words.length - 1].sp = true; } else words.push({ t: w, b: r.b, sp: false }); }); });
      var lines = [], cur = [], curW = 0, first = true;
      words.forEach(function (w) {
        font(w.b ? 'bold' : 'normal', size); w.w = doc.getTextWidth(w.t);
        var avail = width - (first ? indent : 0); font('normal', size); var sp = doc.getTextWidth(' ');
        var add = (cur.length ? sp : 0) + w.w;
        if (cur.length && curW + add > avail) { lines.push({ ws: cur, first: first }); first = false; cur = [w]; curW = w.w; }
        else { cur.push(w); curW += add; }
      });
      if (cur.length) lines.push({ ws: cur, first: first, last: true });
      lines.forEach(function (ln) {
        need(lh);
        var x0 = left + (ln.first ? indent : 0), avail = width - (ln.first ? indent : 0);
        var tot = ln.ws.reduce(function (a, w) { return a + w.w; }, 0);
        font('normal', size);
        var gap = (!ln.last && ln.ws.length > 1 && o.justify !== false) ? (avail - tot) / (ln.ws.length - 1) : doc.getTextWidth(' ');
        var xx = x0;
        ln.ws.forEach(function (w) { font(w.b ? 'bold' : 'normal', size); doc.text(w.t, xx, y + lh * 0.75); xx += w.w + gap; });
        y += lh;
      });
    }
    // Capa
    if (M.logoDataUrl) { try { doc.addImage(M.logoDataUrl, 'PNG', 105 + (L - R) / 2 - 18, T - 5, 36, 36 * 570 / 1059, 'logo', 'FAST'); } catch (e) {} }
    centered(M.instituicao.toUpperCase(), T + 30, 'bold', 12);
    centered(M.unidade.toUpperCase(), T + 30 + LH, 'normal', 12);
    var tl = doc.splitTextToSize(pdfSafe(M.titulo.toUpperCase()), W); font('bold', 12);
    tl.forEach(function (l, i) { centered(l, 135 + i * LH, 'bold', 12); });
    centered(M.subtitulo, 135 + tl.length * LH + 3, 'normal', 12);
    centered(M.local.toUpperCase(), H - B - 12, 'normal', 12);
    centered(String(M.ano), H - B - 12 + LH, 'normal', 12);
    // Folha de rosto
    doc.addPage();
    centered(M.instituicao.toUpperCase(), T + 5, 'bold', 12);
    tl.forEach(function (l, i) { centered(l, 110 + i * LH, 'bold', 12); });
    centered(M.subtitulo, 110 + tl.length * LH + 3, 'normal', 12);
    y = 150; para([{ text: M.natureza }], { size: 11, lh: 11 * 0.3528 * 1.15, indent: 0, left: 80 });
    centered(M.local.toUpperCase(), H - B - 12, 'normal', 12);
    centered(String(M.ano), H - B - 12 + LH, 'normal', 12);
    var textStart = doc.getNumberOfPages() + 1; // a página do sumário entra depois, na posição 3
    // Texto
    M.sections.forEach(function (s) {
      doc.addPage(); y = T;
      font('bold', 12); doc.text(pdfSafe((s.num + ' ' + s.title).toUpperCase()), L, y + LH * 0.75);
      heads.push({ lvl: 1, text: s.num + ' ' + s.title.toUpperCase(), page: doc.getNumberOfPages() });
      y += LH * 2;
      s.blocks.forEach(function (b) {
        if (b.t === 'h2') {
          need(LH * 3); y += LH * 0.5; font('bold', 12); doc.text(pdfSafe(b.num + ' ' + b.text), L, y + LH * 0.75);
          heads.push({ lvl: 2, text: b.num + ' ' + b.text, page: doc.getNumberOfPages() }); y += LH * 1.5;
        } else if (b.t === 'p') { para(b.runs, b.note ? { size: 10, lh: 10 * 0.3528 * 1.2, indent: 0 } : {}); if (b.note) y += 2; }
        else if (b.t === 'list') b.items.forEach(function (it, i) {
          var lead = { text: String.fromCharCode(97 + (i % 26)) + ') ' };
          var endc = it.length && /[.;:]$/.test(it[it.length - 1].text) ? '' : (i === b.items.length - 1 ? '.' : ';');
          para([lead].concat(it, endc ? [{ text: endc }] : []), { indent: 0, left: 12.5 });
        });
        else if (b.t === 'table') {
          need(30); y += 3; font('normal', 10);
          var cap = doc.splitTextToSize(pdfSafe('Tabela ' + b.n + ' – ' + b.caption), W);
          doc.text(cap, L, y + 4); y += cap.length * 4.3 + 1;
          // largura mínima das colunas numéricas: o valor inteiro cabe numa linha (sem quebrar números)
          var fs = 8.5, colSt = {}, body0 = b.rows.map(function (r) { return r.cells.map(pdfSafe); });
          for (var tries = 0; tries < 3; tries++) {
            colSt = { 0: { halign: 'left', cellWidth: 'auto' } }; var sumMin = 0;
            for (var ci = 1; ci < b.head.length; ci++) {
              doc.setFont('times', 'bold'); doc.setFontSize(fs);
              var mw = 0; body0.forEach(function (r) { if (r[ci]) mw = Math.max(mw, doc.getTextWidth(r[ci])); });
              var hw = 0; String(pdfSafe(b.head[ci])).split(' ').forEach(function (w) { hw = Math.max(hw, doc.getTextWidth(w)); });
              var isL = (b.left || []).indexOf(ci) >= 0;
              if (isL) mw = Math.min(mw, 30);
              var w = Math.max(mw, hw) + 2.4; colSt[ci] = isL ? { minCellWidth: w, halign: 'left' } : { minCellWidth: w }; sumMin += w;
            }
            if (sumMin < W - 28) break; fs -= 0.75;
          }
          doc.autoTable({
            startY: y, margin: { left: L, right: R, top: T, bottom: B }, theme: 'plain',
            head: [b.head.map(pdfSafe)], body: body0,
            styles: { font: 'times', fontSize: fs, cellPadding: { top: 0.8, bottom: 0.8, left: 1, right: 1 }, textColor: 20, overflow: 'linebreak', valign: 'middle' },
            headStyles: { fontStyle: 'bold', lineWidth: { top: 0.4, bottom: 0.3 }, lineColor: 0, halign: 'right' },
            columnStyles: colSt,
            bodyStyles: { halign: 'right' },
            didParseCell: function (d) {
              if (d.section === 'head' && d.column.index === 0) d.cell.styles.halign = 'left';
              if (d.section === 'body' && (b.left || []).indexOf(d.column.index) >= 0) d.cell.styles.halign = 'left';
              if (d.section === 'body' && b.rows[d.row.index] && b.rows[d.row.index].bold) d.cell.styles.fontStyle = 'bold';
              if (d.section === 'body' && d.row.index === b.rows.length - 1) d.cell.styles.lineWidth = { bottom: 0.4 }, d.cell.styles.lineColor = 0;
            }
          });
          y = doc.lastAutoTable.finalY + 1.5;
          need(6); font('normal', 10);
          var fl = doc.splitTextToSize(pdfSafe(M.fonteTabela), W); doc.text(fl, L, y + 3.5); y += fl.length * 4.3 + 4;
        }
      });
    });
    // Referências
    doc.addPage(); y = T;
    centered('REFERÊNCIAS', y + LH * 0.75, 'bold', 12); heads.push({ lvl: 0, text: 'REFERÊNCIAS', page: doc.getNumberOfPages() }); y += LH * 2;
    M.referencias.forEach(function (r) { para([{ text: r }], { indent: 0, lh: 12 * 0.3528 * 1.0 + 0.6, justify: false }); y += 4.2; });
    // Sumário (inserido como página 3)
    doc.insertPage(textStart);
    y = T; centered('SUMÁRIO', y + LH * 0.75, 'bold', 12); y += LH * 2;
    heads.forEach(function (h) {
      var pg = String(h.page + 1 - 1); // +1 pela página do sumário; -1 porque a capa não conta
      font(h.lvl === 2 ? 'normal' : 'bold', 12);
      var label = pdfSafe(h.text), pw = doc.getTextWidth(pg);
      var lines = doc.splitTextToSize(label, W - 14);
      lines.forEach(function (l, i) { doc.text(l, L, y + LH * 0.75); if (i < lines.length - 1) y += LH; });
      var lw = doc.getTextWidth(lines[lines.length - 1]);
      font('normal', 12); var dots = ''; var dw = doc.getTextWidth('.');
      var n = Math.max(0, Math.floor((W - lw - pw - 3) / dw)); for (var k = 0; k < n; k++) dots += '.';
      doc.text(dots, L + lw + 1.5, y + LH * 0.75); doc.text(pg, L + W, y + LH * 0.75, { align: 'right' });
      y += LH;
    });
    // Numeração: contada a partir da folha de rosto, exibida a partir da primeira folha textual
    var total = doc.getNumberOfPages();
    for (var p = textStart + 1; p <= total; p++) { doc.setPage(p); font('normal', 10); doc.text(String(p - 1), 210 - R, 20, { align: 'right' }); }
    doc.setProperties({ title: M.titulo + ' – ' + M.subtitulo, author: M.instituicao, subject: 'Relatório técnico (ABNT NBR 14724)', creator: 'Conferência Fundeb' });
    return doc.output('blob');
  }

  var api = { buildModel: buildModel, referencias: referencias, buildDocx: buildDocx, buildPdf: buildPdf, pdfSafe: pdfSafe };
  root.FundebABNT = api;
})(this);
