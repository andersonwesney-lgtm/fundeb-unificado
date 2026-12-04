/* Exportação do relatório em .docx no formato do modelo Tech Play Edu (o mesmo layout do .html):
   cabeçalho com logo, títulos roxos sublinhados, cartões, destaque, gráficos como imagem, tabelas com cabeçalho lilás
   e rodapé "Tech Play Edu · Fundeb · município · página n/N". Lê o relatório já renderizado (#report). */
(function (root) {
  'use strict';
  var ROXO = '632D91', LILAS = 'EFE7F7', LINHA = 'D5D2DC', CINZA = '5B6B70', TINTA = '142428';
  var TW = 9638; // largura útil em twips (A4, margens de 2 cm)

  function x(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
  function runsOf(node, st, out) {
    st = st || {}; out = out || [];
    node.childNodes.forEach(function (n) {
      if (n.nodeType === 3) { var t = n.textContent.replace(/[ \t\r\n]+/g, ' '); if (t) out.push({ text: t, b: !!st.b, sub: !!st.sub }); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName.toLowerCase();
      if (tag === 'br') { out.push({ text: ' ', b: !!st.b }); return; }
      runsOf(n, { b: st.b || tag === 'strong' || tag === 'b', sub: st.sub || tag === 'sub' }, out);
    });
    return out;
  }
  function trim(r) {
    if (r.length) { r[0].text = r[0].text.replace(/^[ \t\r\n]+/, ''); r[r.length - 1].text = r[r.length - 1].text.replace(/[ \t\r\n]+$/, ''); }
    return r.filter(function (q) { return q.text; });
  }
  function txt(node) { return trim(runsOf(node)).map(function (r) { return r.text; }).join('').replace(/[ \t\r\n]+/g, ' '); }
  function wr(text, o) {
    o = o || {};
    var rp = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + (o.b ? '<w:b/>' : '') + (o.caps ? '<w:caps/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') +
      (o.sz ? '<w:sz w:val="' + o.sz + '"/><w:szCs w:val="' + o.sz + '"/>' : '') + (o.sub ? '<w:vertAlign w:val="subscript"/>' : '');
    return '<w:r><w:rPr>' + rp + '</w:rPr><w:t xml:space="preserve">' + x(text) + '</w:t></w:r>';
  }
  function runs(rs, o) { return rs.map(function (r) { return wr(r.text, Object.assign({}, o, { b: r.b || (o && o.b), sub: r.sub })); }).join(''); }
  function wp(content, o) {
    o = o || {};
    var pp = (o.style ? '<w:pStyle w:val="' + o.style + '"/>' : '') + (o.keepNext ? '<w:keepNext/>' : '') + (o.num ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="' + o.num + '"/></w:numPr>' : '') +
      (o.bdr ? '<w:pBdr>' + o.bdr + '</w:pBdr>' : '') + (o.shd ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shd + '"/>' : '') +
      (o.spacing ? '<w:spacing ' + o.spacing + '/>' : '') + (o.ind ? '<w:ind ' + o.ind + '/>' : '') + (o.jc ? '<w:jc w:val="' + o.jc + '"/>' : '');
    return '<w:p>' + (pp ? '<w:pPr>' + pp + '</w:pPr>' : '') + (content || '') + '</w:p>';
  }
  var imgN = 0, images = [];
  function imgRun(b64, wPx, hPx, widthCm) {
    imgN++; var id = 'rIdImg' + imgN; images.push({ id: id, name: 'image' + imgN + '.png', b64: b64 });
    var cx = Math.round(widthCm * 360000), cy = Math.round(cx * hPx / wPx);
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + imgN + '" name="Imagem ' + imgN + '"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + imgN + '" name="image' + imgN + '.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }
  function svgToPng(svg) {
    return new Promise(function (resolve, reject) {
      var w = +svg.getAttribute('width'), h = +svg.getAttribute('height');
      var src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas'), k = 2; c.width = w * k; c.height = h * k;
        var g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        resolve({ b64: c.toDataURL('image/png').split(',')[1], w: w, h: h });
      };
      img.onerror = function () { reject(new Error('gráfico')); };
      img.src = src;
    });
  }
  function border(side, sz, color) { return '<w:' + side + ' w:val="single" w:sz="' + sz + '" w:space="0" w:color="' + color + '"/>'; }
  function cellXml(content, o) {
    o = o || {};
    var tcp = '<w:tcW w:w="' + o.w + '" w:type="dxa"/>' + (o.borders ? '<w:tcBorders>' + o.borders + '</w:tcBorders>' : '') + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') + (o.mar ? '<w:tcMar>' + o.mar + '</w:tcMar>' : '') + '<w:vAlign w:val="' + (o.v || 'center') + '"/>';
    return '<w:tc><w:tcPr>' + tcp + '</w:tcPr>' + content + '</w:tc>';
  }
  function dataTable(tw) {
    var t = tw.querySelector('table');
    var head = Array.prototype.map.call(t.querySelectorAll('thead th'), function (th) { return txt(th); });
    var rows = Array.prototype.map.call(t.querySelectorAll('tbody tr'), function (tr) { return { cls: tr.className || '', cells: Array.prototype.map.call(tr.children, function (td) { return txt(td); }) }; });
    var LEFT = (t.getAttribute('data-left') || '').split(',').filter(Boolean).map(Number);
    var n = head.length, sz = n > 9 ? 15 : 17, w = [], first = 0;
    var ctx = document.createElement('canvas').getContext('2d');
    var meas = function (t, bold, z) { ctx.font = (bold ? 'bold ' : '') + (z / 2 * 96 / 72) + 'px Arial, "Liberation Sans", Helvetica, sans-serif'; return ctx.measureText(t).width * 15; };
    for (var tries = 0; tries < 4; tries++) {
      w = [];
      for (var i = 1; i < n; i++) {
        var m = 0;
        rows.forEach(function (r) { m = Math.max(m, meas(String(r.cells[i] || ''), /tot/.test(r.cls), sz)); });
        if (LEFT.indexOf(i) >= 0) m = Math.min(m, 2300);
        String(head[i] || '').split(' ').forEach(function (q) { m = Math.max(m, meas(q, true, sz)); });
        w.push(Math.ceil(m + 160 + 90));
      }
      var sum = w.reduce(function (a, c) { return a + c; }, 0);
      first = TW - sum;
      if (first >= (n > 9 ? 1900 : 2300) || sz <= 13) break;
      sz--;
    }
    if (first < 1500) { var k = (TW - 1500) / (TW - first); w = w.map(function (c) { return Math.floor(c * k); }); first = 1500; }
    var cols = [first].concat(w);
    var B = border('top', 4, LINHA) + border('left', 4, LINHA) + border('bottom', 4, LINHA) + border('right', 4, LINHA);
    var mar = '<w:top w:w="40" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/>';
    var hx = '<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' + head.map(function (h, i) { return cellXml(wp(wr(h, { b: true, color: ROXO, sz: sz }), { style: 'Tab', jc: 'center' }), { w: cols[i], borders: B, fill: LILAS, mar: mar }); }).join('') + '</w:tr>';
    var bx = rows.map(function (r) {
      var bold = /tot/.test(r.cls), subi = /subi/.test(r.cls);
      return '<w:tr><w:trPr><w:cantSplit/></w:trPr>' + r.cells.map(function (c, i) {
        return cellXml(wp(wr(c, { b: bold, sz: sz, color: subi && i === 0 ? CINZA : null }), { style: 'Tab', jc: (i === 0 || LEFT.indexOf(i) >= 0) ? 'left' : 'right', ind: subi && i === 0 ? 'w:left="240"' : null }), { w: cols[i], borders: B, mar: mar });
      }).join('') + '</w:tr>';
    }).join('');
    return '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + cols.map(function (c) { return '<w:gridCol w:w="' + c + '"/>'; }).join('') + '</w:tblGrid>' + hx + bx + '</w:tbl>' + wp('', { style: 'Esp' });
  }
  function kpiTable(el) {
    var ks = el.querySelectorAll('.kpi'), n = ks.length, gap = 120, cw = Math.floor((TW - gap * (n - 1)) / n), cols = [];
    var cells = '';
    Array.prototype.forEach.call(ks, function (k, i) {
      var cls = k.className, col = /neg/.test(cls) ? 'B5452B' : /pos/.test(cls) ? '2E7D4F' : ROXO;
      var c = wp(wr(txt(k.querySelector('.l')), { sz: 16, color: CINZA }), { style: 'Tab' }) + wp(wr(txt(k.querySelector('.v')), { sz: 28, b: true, color: col }), { style: 'Tab', spacing: 'w:before="40" w:after="20"' }) + wp(wr(txt(k.querySelector('.d')), { sz: 15, color: CINZA }), { style: 'Tab' });
      cells += cellXml(c, { w: cw, borders: border('top', 24, ROXO) + border('left', 4, LINHA) + border('bottom', 4, LINHA) + border('right', 4, LINHA), mar: '<w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/>', v: 'top' });
      cols.push(cw);
      if (i < n - 1) { cells += cellXml(wp(''), { w: gap, borders: '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>' }); cols.push(gap); }
    });
    return '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + cols.map(function (c) { return '<w:gridCol w:w="' + c + '"/>'; }).join('') + '</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>' + cells + '</w:tr></w:tbl>' + wp('', { style: 'Esp' });
  }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:color w:val="' + TINTA + '"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="both"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="3" w:color="' + ROXO + '"/></w:pBdr><w:spacing w:before="360" w:after="160"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="' + ROXO + '"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:jc w:val="left"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="21"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Tab"><w:name w:val="Texto de tabela"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="17"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Nota"><w:name w:val="Nota"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="160" w:line="252" w:lineRule="auto"/></w:pPr><w:rPr><w:color w:val="' + CINZA + '"/><w:sz w:val="16"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Esp"><w:name w:val="Espaço"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60" w:line="160" w:lineRule="exact"/></w:pPr><w:rPr><w:sz w:val="8"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Lista"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="80"/><w:ind w:left="360" w:hanging="260"/></w:pPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="' + CINZA + '"/><w:sz w:val="15"/></w:rPr></w:style>' +
    '</w:styles>';

  function build(JSZip, rep, opts) {
    opts = opts || {}; imgN = 0; images = [];
    var svgs = Array.prototype.slice.call(rep.querySelectorAll('figure.chart svg'));
    return Promise.all(svgs.map(svgToPng)).then(function (pngs) {
      var body = '', lists = [], figIx = 0;
      // cabeçalho
      var hd = rep.querySelector('.rhead');
      if (hd) {
        var left = wp(wr(txt(hd.querySelector('.kicker')), { sz: 15, color: CINZA, caps: true }), { style: 'Tab', jc: 'left', spacing: 'w:after="80"' }) +
          wp(wr(txt(hd.querySelector('h2')), { sz: 38, b: true, color: ROXO }), { style: 'Tab', jc: 'left', spacing: 'w:after="80" w:line="276" w:lineRule="auto"' }) +
          wp(wr(txt(hd.querySelector('.rsub')), { sz: 16, color: CINZA }), { style: 'Tab', jc: 'left' });
        var logo = opts.logoB64 ? wp(imgRun(opts.logoB64, 1059, 570, 2.6), { style: 'Tab', jc: 'right' }) : wp('');
        var nb = '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>';
        body += '<w:tbl><w:tblPr><w:tblW w:w="' + TW + '" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="' + (TW - 1900) + '"/><w:gridCol w:w="1900"/></w:tblGrid><w:tr>' +
          cellXml(left, { w: TW - 1900, borders: nb, v: 'top' }) + cellXml(logo, { w: 1900, borders: nb, v: 'top' }) + '</w:tr></w:tbl>';
        body += wp('', { bdr: '<w:bottom w:val="single" w:sz="24" w:space="1" w:color="' + ROXO + '"/>', spacing: 'w:after="120"' });
      }
      Array.prototype.forEach.call(rep.querySelectorAll(':scope > section'), function (sec) {
        Array.prototype.forEach.call(sec.children, function (el) {
          var tag = el.tagName, cls = el.classList;
          if (tag === 'H3') { var nn = el.querySelector('.n'); body += wp(wr((nn ? nn.textContent.trim() + '. ' : '') + txt(el).replace(/^\d+\s*/, '')), { style: 'Heading1' }); }
          else if (tag === 'H4') body += wp(wr(txt(el)), { style: 'Heading2' });
          else if (tag === 'P') { var r = trim(runsOf(el)); if (r.length) body += wp(runs(r), cls.contains('note') || cls.contains('foot') ? { style: 'Nota' } : {}); }
          else if (tag === 'UL' || tag === 'OL') {
            lists.push(tag === 'OL' ? 1 : 0); var num = lists.length;
            Array.prototype.forEach.call(el.querySelectorAll(':scope > li'), function (li) { body += wp(runs(trim(runsOf(li))), { style: 'Lista', num: num }); });
          }
          else if (cls.contains('kpis')) body += kpiTable(el);
          else if (cls.contains('finding')) body += wp(runs(trim(runsOf(el))), { shd: 'FFF6D5', bdr: '<w:left w:val="single" w:sz="36" w:space="8" w:color="D4A900"/>', ind: 'w:left="200" w:right="80"', spacing: 'w:before="120" w:after="200"' });
          else if (tag === 'FIGURE') { var pg = pngs[figIx++]; if (pg) body += wp(imgRun(pg.b64, pg.w, pg.h, 17), { jc: 'center', spacing: 'w:after="160"' }); }
          else if (cls.contains('tw')) body += dataTable(el);
        });
      });
      body += '<w:sectPr><w:footerReference w:type="default" r:id="rIdFtr"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="510" w:gutter="0"/></w:sectPr>';
      var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
      var fld = function (f, v) { return '<w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:instrText xml:space="preserve"> ' + f + ' </w:instrText></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:t>' + v + '</w:t></w:r><w:r><w:rPr><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>'; };
      var footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ' + NS + '>' + wp(wr(opts.footer || 'Tech Play Edu', { sz: 15, color: CINZA }) + wr(' · página ', { sz: 15, color: CINZA }) + fld('PAGE', '1') + wr('/', { sz: 15, color: CINZA }) + fld('NUMPAGES', '1'), { style: 'Footer' }) + '</w:ftr>';
      var numbering = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
        '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="260"/></w:pPr><w:rPr><w:color w:val="' + ROXO + '"/></w:rPr></w:lvl></w:abstractNum>' +
        '<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="400" w:hanging="300"/></w:pPr></w:lvl></w:abstractNum>' +
        lists.map(function (t, i) { return '<w:num w:numId="' + (i + 1) + '"><w:abstractNumId w:val="' + t + '"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>'; }).join('') + '</w:numbering>';
      var zip = new JSZip();
      zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
      zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
      zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + x(opts.title || 'Relatório Fundeb') + '</dc:title><dc:creator>Tech Play Edu</dc:creator><dc:language>pt-BR</dc:language></cp:coreProperties>');
      zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
        images.map(function (im) { return '<Relationship Id="' + im.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + im.name + '"/>'; }).join('') + '</Relationships>');
      zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + '><w:body>' + body + '</w:body></w:document>');
      zip.file('word/styles.xml', STYLES);
      zip.file('word/numbering.xml', numbering);
      zip.file('word/settings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>');
      zip.file('word/footer1.xml', footer);
      images.forEach(function (im) { zip.file('word/media/' + im.name, im.b64, { base64: true }); });
      return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    });
  }
  root.FundebDocx = { build: build };
})(this);
